import {
  type AgentId,
  type Finding,
  RecommendationInput,
  RecommendationOutput,
  SEVERITY_RANK,
  type Verdict,
  VERDICT_RANK,
} from "@reviewer/contracts";
import { type Agent, InvalidOutputError, parseModelOutput } from "../core/agent";
import { RecommendationDraft } from "../llm/provider";

type Input = typeof RecommendationInput._output;

export function collectFindings(input: Input): Finding[] {
  return [
    ...(input.documents.output?.findings ?? []),
    ...(input.identity.output?.findings ?? []),
    ...(input.risk.output?.findings ?? []),
    ...input.syntheticFindings,
  ];
}

export function inputsMissing(input: Input): AgentId[] {
  return [input.documents, input.identity, input.risk].filter((r) => r.status === "FAILED").map((r) => r.agentId);
}

/** Strictest verdict the rules allow. The model may escalate past it, never relax it. */
export function ruleFloor(findings: Finding[], missing: AgentId[]): Verdict {
  const max = Math.max(-1, ...findings.map((f) => SEVERITY_RANK[f.severity]));
  if (max >= SEVERITY_RANK.CRITICAL) return "REJECT";
  if (max >= SEVERITY_RANK.MEDIUM || missing.length > 0) return "REFER";
  return "APPROVE";
}

export function stricter(a: Verdict, b: Verdict): Verdict {
  return VERDICT_RANK[a] >= VERDICT_RANK[b] ? a : b;
}

const VERDICT_TEXT: Record<Verdict, string> = { APPROVE: "approve", REFER: "refer for manual review", REJECT: "reject" };

/** Deterministic templated explanation used when the model cannot produce valid output. */
export function fallbackRecommendation(input: Input): RecommendationOutput {
  const findings = collectFindings(input);
  const missing = inputsMissing(input);
  const floor = ruleFloor(findings, missing);
  const material = [...findings]
    .filter((f) => SEVERITY_RANK[f.severity] >= SEVERITY_RANK.LOW)
    .sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  return {
    verdict: floor,
    confidence: 0.5,
    summary: `Templated explanation (model output unavailable). The rules require: ${VERDICT_TEXT[floor]}.`,
    reasons:
      material.length > 0
        ? material.map((f) => ({ text: `${f.title} (${f.severity.toLowerCase()}).`, findingIds: [f.id] }))
        : [{ text: "No findings at low severity or above.", findingIds: [] }],
    ruleFloor: floor,
    inputsMissing: missing,
    degraded: true,
  };
}

export const recommendationAgent: Agent<typeof RecommendationInput, typeof RecommendationOutput> = {
  id: "recommendation",
  goal: "Combine the specialists' findings into one verdict with a grounded explanation.",
  role: "SYNTHESISER",
  input: RecommendationInput,
  output: RecommendationOutput,
  timeoutMs: 8000,
  maxAttempts: 2,
  async run(input, ctx) {
    await ctx.pace();
    const findings = collectFindings(input);
    const missing = inputsMissing(input);
    const floor = ruleFloor(findings, missing);

    const draft = parseModelOutput(
      RecommendationDraft,
      await ctx.llm.complete({
        task: "recommendation.explain",
        system:
          "You recommend APPROVE, REFER or REJECT for a synthetic onboarding case from specialist findings. " +
          "Cite finding ids for every reason. You may be stricter than the rule floor, never more lenient.",
        input: {
          caseRef: input.caseRef,
          ruleFloor: floor,
          inputsMissing: missing,
          findings: findings.map(({ id, code, severity, title, detail }) => ({ id, code, severity, title, detail })),
        },
        schema: RecommendationDraft,
        signal: ctx.signal,
      }),
    );

    // Guardrail 2: grounding. Every cited finding must exist in the inputs.
    const known = new Set(findings.map((f) => f.id));
    for (const reason of draft.reasons) {
      for (const id of reason.findingIds) {
        if (!known.has(id)) throw new InvalidOutputError(`reason cites unknown finding id "${id}"`);
      }
    }

    // Guardrail 1: the model can escalate, never relax.
    const verdict = stricter(floor, draft.verdict);
    // Guardrail 3: missing inputs cap confidence.
    const confidence = missing.length > 0 ? Math.min(draft.confidence, 0.5) : draft.confidence;

    return {
      verdict,
      confidence,
      summary: draft.summary,
      reasons: draft.reasons,
      ruleFloor: floor,
      inputsMissing: missing,
      llmVerdict: draft.verdict,
    };
  },
  fallback: fallbackRecommendation,
};
