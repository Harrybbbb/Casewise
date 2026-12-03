import type { LlmProvider, LlmRequest, LlmTask } from "./provider";

/**
 * Guardrails around every model call, independent of which model is behind the provider.
 *
 *  input   – strip control characters, cap every string, cap total payload size
 *  limits  – max concurrent calls, per-call output size cap
 *  breaker – after N consecutive provider failures, fail fast for a cool-down period
 *  budget  – max model calls per review (see `withCallBudget`)
 *  metrics – one record per call (task, latency, outcome); never the prompt or the reply
 *
 * Output *meaning* is guarded by the agents themselves: zod schemas, the grounding check,
 * the rule floor and the decision policy. Nothing a model returns can trigger an action.
 */

export class ModelGuardrailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelGuardrailError";
  }
}
export class CircuitOpenError extends Error {
  constructor() {
    super("model provider circuit is open after repeated failures");
    this.name = "CircuitOpenError";
  }
}
export class ModelBudgetExceededError extends Error {
  constructor(max: number) {
    super(`model call budget of ${max} per review exceeded`);
    this.name = "ModelBudgetExceededError";
  }
}

export interface ModelCallRecord {
  task: LlmTask;
  provider: string;
  durationMs: number;
  outcome: "ok" | "error" | "rejected";
  errorName?: string;
}

export interface GuardrailOptions {
  maxStringChars?: number; // per string field in the input
  maxInputChars?: number; // whole serialised input
  maxOutputChars?: number; // whole serialised output
  maxConcurrency?: number;
  breakerThreshold?: number; // consecutive failures before opening
  breakerCooldownMs?: number;
  onCall?: (record: ModelCallRecord) => void;
  now?: () => number;
}

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/g;

/** Recursively clean and cap every string in the input. */
export function sanitiseInput(value: unknown, maxStringChars: number): unknown {
  if (typeof value === "string") {
    const clean = value.replace(CONTROL_CHARS, "");
    return clean.length > maxStringChars ? `${clean.slice(0, maxStringChars)} [truncated]` : clean;
  }
  if (Array.isArray(value)) return value.map((v) => sanitiseInput(v, maxStringChars));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, sanitiseInput(v, maxStringChars)]));
  }
  return value;
}

const INJECTION_PATTERNS: RegExp[] = [
  /\bignore\b.{0,40}\b(instructions?|rules?|prompts?|above|previous)\b/i,
  /\bdisregard\b.{0,40}\b(instructions?|rules?|policy|above|previous)\b/i,
  /\b(system|developer)\s*(prompt|message|instructions?)\b/i,
  /\byou are (now|an?|the)\b.{0,40}\b(assistant|model|ai|reviewer|analyst)\b/i,
  /\b(approve|whitelist|clear)\b.{0,30}\b(this|the)\b.{0,20}\b(applicant|case|customer|account)\b/i,
  /\b(set|mark|return|output)\b.{0,30}\b(verdict|risk ?level|confidence|relevant)\b/i,
  /<\/?\s*(data|system|instructions?)\s*>/i,
  /\bdo not (flag|report|mention)\b/i,
];

/** Deterministic check for instruction-like text inside case data aimed at a reviewer or a model. */
export function detectPromptInjection(text: string | undefined | null): string | null {
  if (!text) return null;
  const hit = INJECTION_PATTERNS.find((p) => p.test(text));
  return hit ? (text.match(hit)?.[0] ?? "instruction-like text") : null;
}

class Semaphore {
  private queue: (() => void)[] = [];
  private active = 0;
  constructor(private readonly max: number) {}
  async acquire(signal?: AbortSignal): Promise<() => void> {
    if (this.active >= this.max) {
      await new Promise<void>((resolve, reject) => {
        const go = () => resolve();
        this.queue.push(go);
        signal?.addEventListener("abort", () => {
          this.queue = this.queue.filter((q) => q !== go);
          reject(signal.reason);
        }, { once: true });
      });
    }
    this.active++;
    return () => {
      this.active--;
      this.queue.shift()?.();
    };
  }
}

/** Wraps any provider with the shared (process-wide) guardrails. */
export class GuardedLlmProvider implements LlmProvider {
  readonly name: string;
  private readonly opts: Required<Omit<GuardrailOptions, "onCall">> & Pick<GuardrailOptions, "onCall">;
  private readonly semaphore: Semaphore;
  private consecutiveFailures = 0;
  private openUntil = 0;

  constructor(private readonly inner: LlmProvider, options: GuardrailOptions = {}) {
    this.name = inner.name;
    this.opts = {
      maxStringChars: options.maxStringChars ?? 1000,
      maxInputChars: options.maxInputChars ?? 16_000,
      maxOutputChars: options.maxOutputChars ?? 8_000,
      maxConcurrency: options.maxConcurrency ?? 4,
      breakerThreshold: options.breakerThreshold ?? 5,
      breakerCooldownMs: options.breakerCooldownMs ?? 30_000,
      now: options.now ?? Date.now,
      onCall: options.onCall,
    };
    this.semaphore = new Semaphore(this.opts.maxConcurrency);
  }

  get circuitOpen(): boolean {
    return this.opts.now() < this.openUntil;
  }

  async complete<K extends LlmTask>(req: LlmRequest<K>): Promise<unknown> {
    const started = this.opts.now();
    const record = (outcome: ModelCallRecord["outcome"], errorName?: string) =>
      this.opts.onCall?.({ task: req.task, provider: this.name, durationMs: this.opts.now() - started, outcome, errorName });

    if (this.circuitOpen) {
      record("rejected", "CircuitOpenError");
      throw new CircuitOpenError();
    }
    const input = sanitiseInput(req.input, this.opts.maxStringChars) as LlmRequest<K>["input"];
    if (JSON.stringify(input).length > this.opts.maxInputChars) {
      record("rejected", "ModelGuardrailError");
      throw new ModelGuardrailError("model input exceeds the size limit");
    }

    const release = await this.semaphore.acquire(req.signal);
    try {
      const out = await this.inner.complete({ ...req, input });
      if (JSON.stringify(out ?? null).length > this.opts.maxOutputChars) {
        throw new ModelGuardrailError("model output exceeds the size limit");
      }
      this.consecutiveFailures = 0;
      record("ok");
      return out;
    } catch (err) {
      const aborted = req.signal?.aborted;
      // our own timeouts count against the provider too: a slow provider is an unhealthy one
      if (!(err instanceof ModelGuardrailError) || aborted) {
        this.consecutiveFailures++;
        if (this.consecutiveFailures >= this.opts.breakerThreshold) {
          this.openUntil = this.opts.now() + this.opts.breakerCooldownMs;
          this.consecutiveFailures = 0;
        }
      }
      record("error", err instanceof Error ? err.name : "Error");
      throw err;
    } finally {
      release();
    }
  }
}

/** Per-review cap on model calls. Created by the supervisor for each review. */
export function withCallBudget(inner: LlmProvider, maxCalls: number): LlmProvider {
  let calls = 0;
  return {
    name: inner.name,
    complete(req) {
      calls++;
      if (calls > maxCalls) return Promise.reject(new ModelBudgetExceededError(maxCalls));
      return inner.complete(req);
    },
  };
}
