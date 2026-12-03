import {
  AGENT_META,
  type AgentId,
  type AgentResultOf,
  type AutonomyMode,
  type Finding,
  OnboardingCase,
  type PolicyEvaluation,
  RecommendationInput,
  type RecommendationOutput,
  type ReviewStatus,
  SPECIALIST_IDS,
  type StepStatus,
} from "@reviewer/contracts";
import { documentCompletenessAgent } from "../agents/document-completeness.agent";
import { identityConsistencyAgent } from "../agents/identity-consistency.agent";
import { collectFindings, recommendationAgent } from "../agents/recommendation.agent";
import { riskIndicatorAgent } from "../agents/risk-indicator.agent";
import { faultWrapper } from "../fault-injection";
import { withCallBudget } from "../llm/guardrails";
import type { LlmProvider } from "../llm/provider";
import { evaluatePolicy, POLICY_ACTOR } from "../policy/decision-policy";
import { isoDate, sha256, smallHash } from "../util";
import { sleep } from "./agent";
import type { EventSink } from "./event-sink";
import { runAgent, type RunDeps } from "./run-agent";

const SUPERVISOR = "supervisor";

/** Executes an action the policy authorised. Implemented by DecisionsService in the API. */
export interface ActionExecutor {
  executePolicyAction(args: {
    reviewId: string;
    action: "APPROVE";
    evaluation: PolicyEvaluation;
    recommendation: RecommendationOutput;
  }): Promise<void>;
}

export interface SupervisorDeps {
  sink: EventSink;
  llm: LlmProvider;
  executor: ActionExecutor;
  now?: () => Date;
  deadlineMs?: number; // REVIEW_DEADLINE_MS
  allowFaultInjection?: boolean;
  autonomyEnabled?: boolean;
  minConfidence?: number;
  /** Simulated agent latency in ms range [min, max]; omit for none. */
  simulatedLatency?: [number, number];
  timeoutScale?: number;
  backoffScale?: number;
  random?: () => number;
  /** Max model calls in one review (guardrail against runaway retries or loops). */
  maxModelCalls?: number;
}

export interface ReviewRequest {
  reviewId: string;
  mode: AutonomyMode;
  caseSnapshot: unknown;
}

export interface ReviewOutcome {
  status: ReviewStatus;
  results: Partial<Record<AgentId, AgentResultOf<unknown>>>;
  recommendation?: RecommendationOutput;
  policy?: PolicyEvaluation;
  findings: Finding[];
  failureReason?: string;
}

export const PLAN = [
  { stage: 1, mode: "parallel", steps: [...SPECIALIST_IDS] as string[] },
  { stage: 2, mode: "handoff", steps: ["recommendation"] },
  { stage: 3, mode: "rules", steps: ["decision-policy"] },
];

/**
 * Supervisor: fixed, typed, staged plan. No loops, so termination is guaranteed:
 * 4 steps × maxAttempts bounded calls under a global deadline.
 */
export async function runReview(req: ReviewRequest, deps: SupervisorDeps): Promise<ReviewOutcome> {
  const { sink } = deps;
  const now = deps.now ?? (() => new Date());

  // Termination: snapshot fails schema validation → FAILED before any agent runs.
  const parsed = OnboardingCase.safeParse(req.caseSnapshot);
  if (!parsed.success) {
    await sink.emit({ type: "review.failed", reason: "case snapshot failed schema validation" }, SUPERVISOR);
    return { status: "FAILED", results: {}, findings: [], failureReason: "invalid_snapshot" };
  }
  const c = parsed.data;

  await sink.emit({ type: "review.planned", stages: PLAN }, SUPERVISOR);

  const deadline = Date.now() + (deps.deadlineMs ?? 30_000);
  const fault = deps.allowFaultInjection && c.simulate ? c.simulate : undefined;
  const [minLat, maxLat] = deps.simulatedLatency ?? [0, 0];
  const llm = withCallBudget(deps.llm, deps.maxModelCalls ?? 24);
  const depsFor = (agentId: AgentId): RunDeps => ({
    sink,
    deadline: agentId === "recommendation" ? undefined : deadline,
    timeoutScale: deps.timeoutScale,
    backoffScale: deps.backoffScale,
    random: deps.random,
    wrapAttempt: fault?.agent === agentId ? faultWrapper(fault.fault) : undefined,
    ctx: {
      reviewId: req.reviewId,
      llm,
      now,
      pace: () =>
        maxLat > 0 ? sleep(minLat + (smallHash(`${req.reviewId}:${agentId}`) % Math.max(1, maxLat - minLat))) : Promise.resolve(),
    },
  });

  // ── Stage 1: specialists in parallel, each with a projection of the case (not the whole case)
  const asOf = isoDate(now());
  const docsIndexed = c.documents.map((d, index) => ({ id: d.id, index, type: d.type, extracted: d.extracted }));
  const [documents, identity, risk] = await Promise.all([
    runAgent(
      documentCompletenessAgent,
      { customerType: c.customerType, documents: c.documents, directors: c.identity.directors, asOf },
      depsFor("document-completeness"),
    ),
    runAgent(
      identityConsistencyAgent,
      {
        customerType: c.customerType,
        form: {
          fullName: c.profile.fullName,
          dateOfBirth: c.identity.dateOfBirth,
          address: `${c.address.line1}, ${c.address.city}, ${c.address.postcode}`,
        },
        directors: c.identity.directors,
        documents: docsIndexed,
      },
      depsFor("identity-consistency"),
    ),
    runAgent(
      riskIndicatorAgent,
      {
        customerType: c.customerType,
        names: [
          { name: c.profile.fullName, path: "profile.fullName" },
          ...c.identity.directors.map((d, i) => ({ name: d.fullName, path: `identity.directors[${i}].fullName` })),
        ],
        nationality: c.identity.nationality,
        addressCountry: c.address.country,
        employment: c.employment,
        riskIndicators: c.riskIndicators,
      },
      depsFor("risk-indicator"),
    ),
  ]);

  // ── Hand-off: only after every stage-1 step is terminal. Failed specialists become findings.
  const syntheticFindings: Finding[] = [documents, identity, risk]
    .filter((r) => r.status === "FAILED")
    .map((r) => ({
      id: `supervisor:AGENT_UNAVAILABLE:${r.agentId}`,
      code: "AGENT_UNAVAILABLE" as const,
      severity: "HIGH" as const,
      title: `${AGENT_META[r.agentId].name} did not complete`,
      detail: `The ${AGENT_META[r.agentId].name.toLowerCase()} check failed after ${r.attempts} ${r.attempts === 1 ? "attempt" : "attempts"} (${r.error?.kind.toLowerCase() ?? "error"}).`,
      evidence: [{ path: `agents.${r.agentId}`, observed: `FAILED (${r.error?.kind ?? "unknown"})`, expected: "COMPLETED" }],
    }));
  const handoff = RecommendationInput.parse({ caseRef: c.reference, documents, identity, risk, syntheticFindings });
  const payloadHash = sha256(handoff);
  await sink.emit({ type: "handoff", from: [...SPECIALIST_IDS], to: "recommendation", payloadHash }, SUPERVISOR);

  // ── Stage 2: recommendation
  const rec = await runAgent(recommendationAgent, handoff, depsFor("recommendation"));
  const results = { "document-completeness": documents, "identity-consistency": identity, "risk-indicator": risk, recommendation: rec };
  const findings = collectFindings(handoff);
  if (rec.status === "FAILED" || !rec.output) {
    await sink.emit({ type: "review.failed", reason: "recommendation could not be produced" }, SUPERVISOR);
    return { status: "FAILED", results, findings, failureReason: "recommendation_unavailable" };
  }
  const recommendation: RecommendationOutput = { ...rec.output, degraded: rec.degraded || rec.output.degraded || undefined };
  await sink.emit(
    {
      type: "recommendation.produced",
      verdict: recommendation.verdict,
      confidence: recommendation.confidence,
      ruleFloor: recommendation.ruleFloor,
      llmVerdict: recommendation.llmVerdict,
      summary: recommendation.summary,
      reasons: recommendation.reasons,
      inputsMissing: recommendation.inputsMissing,
      inputsHash: payloadHash,
      degraded: recommendation.degraded,
    },
    "agent:recommendation",
  );

  // ── Stage 3: decision policy (rules, not an agent)
  const t0 = Date.now();
  const steps = Object.fromEntries(
    Object.values(results).map((r) => [r.agentId, r.status as StepStatus]),
  ) as Record<AgentId, StepStatus>;
  const policy = evaluatePolicy({
    mode: req.mode,
    steps,
    degraded: Object.values(results).filter((r) => r.degraded).map((r) => r.agentId),
    recommendation,
    findings,
    autonomyEnabled: deps.autonomyEnabled ?? true,
    minConfidence: deps.minConfidence,
  });
  await sink.emit({ type: "policy.evaluated", ...policy, durationMs: Date.now() - t0 }, POLICY_ACTOR);

  if (policy.outcome === "AUTO_EXECUTE") {
    await deps.executor.executePolicyAction({ reviewId: req.reviewId, action: "APPROVE", evaluation: policy, recommendation });
    return { status: "CLOSED", results, recommendation, policy, findings };
  }
  const failed = policy.checks.filter((ch) => !ch.passed);
  await sink.emit({ type: "review.awaiting_human", reasons: failed.map((ch) => ch.detail) }, SUPERVISOR);
  return { status: "AWAITING_HUMAN", results, recommendation, policy, findings };
}
