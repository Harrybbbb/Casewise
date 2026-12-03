import { readFileSync } from "node:fs";
import path from "node:path";
import { OnboardingCase } from "@reviewer/contracts";
import {
  type ActionExecutor,
  InMemoryEventSink,
  type LlmProvider,
  type MockOverrides,
  MockLlmProvider,
  POLICY_ACTOR,
  runReview,
} from "../src";

export const FIXED_NOW = new Date("2026-12-03T12:00:00Z");

export function sampleCase(ref: string): OnboardingCase {
  const file = path.resolve(__dirname, "../../db/seed/cases", `${ref}.json`);
  return OnboardingCase.parse(JSON.parse(readFileSync(file, "utf8")));
}

/** Test executor: records the policy action the same way DecisionsService does. */
export class InMemoryExecutor implements ActionExecutor {
  executed: string[] = [];
  constructor(private sink: InMemoryEventSink) {}
  async executePolicyAction(args: Parameters<ActionExecutor["executePolicyAction"]>[0]) {
    this.executed.push(args.reviewId);
    await this.sink.emit({ type: "action.executed", action: args.action, actor: POLICY_ACTOR }, POLICY_ACTOR);
    await this.sink.emit({ type: "review.closed", finalAction: args.action }, POLICY_ACTOR);
  }
}

export async function review(
  snapshot: unknown,
  opts: { mode?: "HUMAN_APPROVAL_REQUIRED" | "HUMAN_REVIEW_ON_EXCEPTION"; overrides?: MockOverrides; llm?: LlmProvider } = {},
) {
  const sink = new InMemoryEventSink();
  const executor = new InMemoryExecutor(sink);
  const outcome = await runReview(
    { reviewId: "rev_test", mode: opts.mode ?? "HUMAN_REVIEW_ON_EXCEPTION", caseSnapshot: snapshot },
    {
      sink,
      executor,
      llm: opts.llm ?? new MockLlmProvider(opts.overrides),
      now: () => FIXED_NOW,
      allowFaultInjection: true,
      autonomyEnabled: true,
      timeoutScale: 0.01, // 5 s → 50 ms
      backoffScale: 0,
      random: () => 0.5,
    },
  );
  return { sink, executor, outcome };
}
