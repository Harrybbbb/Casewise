import type { z } from "zod";
import type { AgentId } from "@reviewer/contracts";
import type { LlmProvider } from "../llm/provider";

export interface AgentContext {
  reviewId: string;
  attempt: number;
  signal: AbortSignal; // aborted on timeout
  llm: LlmProvider;
  now: () => Date; // injectable clock for tests
  /** Simulated latency for the mock provider; resolves immediately in tests. */
  pace: () => Promise<void>;
}

export interface Agent<I extends z.ZodTypeAny, O extends z.ZodTypeAny> {
  id: AgentId;
  goal: string;
  role: "SPECIALIST" | "SYNTHESISER";
  input: I;
  output: O;
  timeoutMs: number;
  maxAttempts: number;
  run(input: z.infer<I>, ctx: AgentContext): Promise<z.infer<O>>;
  /** Deterministic templated output used when every attempt fails. Result is marked degraded. */
  fallback?: (input: z.infer<I>) => z.infer<O>;
}

export class InvalidOutputError extends Error {
  readonly kind = "INVALID_OUTPUT" as const;
  constructor(message: string) {
    super(message);
    this.name = "InvalidOutputError";
  }
}

export class AgentTimeoutError extends Error {
  readonly kind = "TIMEOUT" as const;
  constructor(ms: number) {
    super(`timed out after ${(ms / 1000).toFixed(1)} s`);
    this.name = "AgentTimeoutError";
  }
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ms <= 0) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(signal.reason ?? new Error("aborted"));
      },
      { once: true },
    );
  });
}

/** Parse a model response against a schema; invalid output is a failed attempt. */
export function parseModelOutput<T>(schema: z.ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new InvalidOutputError(
      `model output failed validation at ${first?.path.join(".") || "(root)"}: ${first?.message ?? "invalid"}`,
    );
  }
  return parsed.data;
}
