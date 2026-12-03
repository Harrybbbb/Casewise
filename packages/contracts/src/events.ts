import { z } from "zod";
import { AgentErrorKind, AgentId, Verdict } from "./agents";
import { AutonomyMode } from "./reviews";
import { DecisionAction, PolicyCheck } from "./decisions";

export const ReviewEvent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("review.created"),
    autonomyMode: AutonomyMode,
    policyVersion: z.string(),
    caseSnapshotHash: z.string(),
  }),
  z.object({ type: z.literal("review.planned"), stages: z.array(z.object({ stage: z.number(), steps: z.array(z.string()), mode: z.string() })) }),
  z.object({ type: z.literal("step.started"), agentId: AgentId, attempt: z.number() }),
  z.object({
    type: z.literal("step.attempt_failed"),
    agentId: AgentId,
    attempt: z.number(),
    kind: AgentErrorKind,
    message: z.string(),
    retryInMs: z.number(),
  }),
  z.object({
    type: z.literal("step.completed"),
    agentId: AgentId,
    attempts: z.number(),
    durationMs: z.number(),
    output: z.unknown(),
    degraded: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("step.failed"),
    agentId: AgentId,
    attempts: z.number(),
    kind: AgentErrorKind,
    message: z.string(),
  }),
  z.object({ type: z.literal("handoff"), from: z.array(AgentId), to: AgentId, payloadHash: z.string() }),
  z.object({
    type: z.literal("recommendation.produced"),
    verdict: Verdict,
    confidence: z.number(),
    ruleFloor: Verdict,
    llmVerdict: Verdict.optional(),
    summary: z.string(),
    reasons: z.array(z.object({ text: z.string(), findingIds: z.array(z.string()) })),
    inputsMissing: z.array(AgentId),
    inputsHash: z.string(),
    degraded: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("policy.evaluated"),
    outcome: z.enum(["AUTO_EXECUTE", "HUMAN_REQUIRED"]),
    policyVersion: z.string(),
    checks: z.array(PolicyCheck),
    durationMs: z.number().optional(),
  }),
  z.object({ type: z.literal("action.executed"), action: DecisionAction, actor: z.string() }),
  z.object({ type: z.literal("review.awaiting_human"), reasons: z.array(z.string()) }),
  z.object({
    type: z.literal("decision.recorded"),
    action: DecisionAction,
    actor: z.string(),
    rationale: z.string(),
    agreesWithRecommendation: z.boolean(),
  }),
  z.object({ type: z.literal("review.closed"), finalAction: DecisionAction }),
  z.object({ type: z.literal("review.failed"), reason: z.string() }),
  z.object({ type: z.literal("review.superseded"), by: z.string(), reason: z.string() }),
]);
export type ReviewEvent = z.infer<typeof ReviewEvent>;
export type ReviewEventType = ReviewEvent["type"];
