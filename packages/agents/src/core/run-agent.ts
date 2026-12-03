import type { z } from "zod";
import type { AgentErrorKind, AgentResultOf } from "@reviewer/contracts";
import { type Agent, type AgentContext, AgentTimeoutError, InvalidOutputError, sleep } from "./agent";
import type { EventSink } from "./event-sink";

export interface RunDeps {
  sink: EventSink;
  ctx: Omit<AgentContext, "attempt" | "signal">;
  /** Absolute epoch ms after which no new attempt may start (global review deadline). */
  deadline?: number;
  /** Multiplier on agent timeouts (tests use a small value). */
  timeoutScale?: number;
  /** Multiplier on backoff delays (tests use 0). */
  backoffScale?: number;
  random?: () => number;
  /** Wraps each attempt, used by dev-only fault injection. */
  wrapAttempt?: (attempt: number, run: () => Promise<unknown>, signal: AbortSignal) => Promise<unknown>;
}

const BACKOFF_MS = [250, 750];
const SAFE_ERROR_NAMES = new Set(["SimulatedFaultError", "ModelGuardrailError", "CircuitOpenError", "ModelBudgetExceededError"]);

export function backoff(attempt: number, random: () => number = Math.random, scale = 1): number {
  const base = BACKOFF_MS[Math.min(attempt - 1, BACKOFF_MS.length - 1)] ?? 750;
  const jitter = 1 + (random() * 0.4 - 0.2); // ±20%
  return Math.round(base * jitter * scale);
}

export async function withTimeout<T>(ms: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new AgentTimeoutError(ms);
      controller.abort(err);
      reject(err);
    }, ms);
  });
  try {
    return await Promise.race([fn(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function classify(err: unknown): AgentErrorKind {
  if (err instanceof AgentTimeoutError) return "TIMEOUT";
  if (err instanceof InvalidOutputError) return "INVALID_OUTPUT";
  return "EXCEPTION";
}

/** Never include provider bodies or stack traces; only our own error classes keep their message. */
export function safeMessage(err: unknown): string {
  if (err instanceof AgentTimeoutError || err instanceof InvalidOutputError) return err.message;
  if (err instanceof Error && SAFE_ERROR_NAMES.has(err.name)) return err.message;
  return "agent raised an exception";
}

/**
 * Run one agent with input validation, per-attempt timeout, bounded retries with backoff,
 * output validation and (optionally) a deterministic fallback. Emits every state change.
 */
export async function runAgent<I extends z.ZodTypeAny, O extends z.ZodTypeAny>(
  agent: Agent<I, O>,
  rawInput: unknown,
  deps: RunDeps,
): Promise<AgentResultOf<z.infer<O>>> {
  const input = agent.input.parse(rawInput); // bad input = programming error → throws
  const actor = `agent:${agent.id}`;
  const started = Date.now();
  const elapsed = () => Date.now() - started;
  const random = deps.random ?? Math.random;
  const timeoutMs = Math.max(1, Math.round(agent.timeoutMs * (deps.timeoutScale ?? 1)));

  for (let attempt = 1; attempt <= agent.maxAttempts; attempt++) {
    const remaining = deps.deadline === undefined ? Infinity : deps.deadline - Date.now();
    if (remaining <= 0) {
      const message = "review deadline exceeded before attempt could start";
      await deps.sink.emit(
        { type: "step.failed", agentId: agent.id, attempts: attempt - 1, kind: "TIMEOUT", message },
        actor,
      );
      return { agentId: agent.id, status: "FAILED", attempts: attempt - 1, durationMs: elapsed(), error: { kind: "TIMEOUT", message } };
    }

    await deps.sink.emit({ type: "step.started", agentId: agent.id, attempt }, actor);
    try {
      const raw = await withTimeout(Math.min(timeoutMs, remaining), (signal) => {
        const run = () => agent.run(input, { ...deps.ctx, attempt, signal });
        return deps.wrapAttempt ? deps.wrapAttempt(attempt, run, signal) : run();
      });
      const parsed = agent.output.safeParse(raw);
      if (!parsed.success) {
        const first = parsed.error.issues[0];
        throw new InvalidOutputError(`output failed validation at ${first?.path.join(".") || "(root)"}`);
      }
      const durationMs = elapsed();
      await deps.sink.emit(
        { type: "step.completed", agentId: agent.id, attempts: attempt, durationMs, output: parsed.data },
        actor,
      );
      return { agentId: agent.id, status: "COMPLETED", output: parsed.data, attempts: attempt, durationMs };
    } catch (err) {
      const kind = classify(err);
      const message = safeMessage(err);
      const last = attempt === agent.maxAttempts;

      if (last && agent.fallback) {
        await deps.sink.emit(
          { type: "step.attempt_failed", agentId: agent.id, attempt, kind, message, retryInMs: 0 },
          actor,
        );
        try {
          const output = agent.output.parse(agent.fallback(input));
          const durationMs = elapsed();
          await deps.sink.emit(
            { type: "step.completed", agentId: agent.id, attempts: attempt, durationMs, output, degraded: true },
            actor,
          );
          return { agentId: agent.id, status: "COMPLETED", output, attempts: attempt, durationMs, degraded: true };
        } catch {
          const fbMessage = "fallback output also failed validation";
          await deps.sink.emit(
            { type: "step.failed", agentId: agent.id, attempts: attempt, kind: "INVALID_OUTPUT", message: fbMessage },
            actor,
          );
          return {
            agentId: agent.id,
            status: "FAILED",
            attempts: attempt,
            durationMs: elapsed(),
            error: { kind: "INVALID_OUTPUT", message: fbMessage },
          };
        }
      }

      if (last) {
        await deps.sink.emit({ type: "step.failed", agentId: agent.id, attempts: attempt, kind, message }, actor);
        return { agentId: agent.id, status: "FAILED", attempts: attempt, durationMs: elapsed(), error: { kind, message } };
      }

      const retryInMs = backoff(attempt, random, deps.backoffScale ?? 1);
      await deps.sink.emit(
        { type: "step.attempt_failed", agentId: agent.id, attempt, kind, message, retryInMs },
        actor,
      );
      await sleep(retryInMs);
    }
  }
  throw new Error("unreachable");
}
