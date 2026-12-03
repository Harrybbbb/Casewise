import {
  type AgentId,
  type AutonomyMode,
  type Finding,
  type PolicyCheck,
  type PolicyEvaluation,
  type RecommendationOutput,
  SEVERITY_RANK,
  type StepStatus,
} from "@reviewer/contracts";

export const POLICY_VERSION = "policy-v1";
export const POLICY_ACTOR = "policy:v1";
export const DEFAULT_MIN_CONFIDENCE = 0.85;

export interface PolicyInput {
  mode: AutonomyMode;
  steps: Record<AgentId, StepStatus>;
  /** Agent ids whose step completed in degraded mode (e.g. templated fallback). */
  degraded?: AgentId[];
  recommendation: RecommendationOutput;
  findings: Finding[];
  autonomyEnabled: boolean; // env kill switch
  minConfidence?: number;
}

/**
 * Policy v1. Pure rules, no model. The only automatic action it can authorise is APPROVE,
 * only in HUMAN_REVIEW_ON_EXCEPTION mode, and only when every check passes.
 */
export function evaluatePolicy(input: PolicyInput): PolicyEvaluation {
  const min = input.minConfidence ?? DEFAULT_MIN_CONFIDENCE;
  const notOk = (Object.entries(input.steps) as [AgentId, StepStatus][]).filter(([, s]) => s !== "COMPLETED");
  const degraded = [...new Set([...(input.degraded ?? []), ...(input.recommendation.degraded ? (["recommendation"] as AgentId[]) : [])])];
  const material = input.findings.filter((f) => SEVERITY_RANK[f.severity] >= SEVERITY_RANK.MEDIUM);
  const verdict = input.recommendation.verdict;

  const checks: PolicyCheck[] = [
    {
      id: "mode",
      label: "Mode allows automation",
      passed: input.mode === "HUMAN_REVIEW_ON_EXCEPTION",
      detail:
        input.mode === "HUMAN_REVIEW_ON_EXCEPTION"
          ? "Human review on exception: clean approvals may be executed."
          : "Human approval required: every recommendation waits for a person.",
    },
    {
      id: "kill_switch",
      label: "Automation is switched on",
      passed: input.autonomyEnabled,
      detail: input.autonomyEnabled ? "AUTONOMY_ENABLED is true." : "AUTONOMY_ENABLED is false (kill switch on).",
    },
    {
      id: "all_steps_ok",
      label: "All agents completed",
      passed: notOk.length === 0 && degraded.length === 0,
      detail:
        notOk.length > 0
          ? `${notOk.map(([id]) => id).join(", ")} did not complete.`
          : degraded.length > 0
            ? `${degraded.join(", ")} completed in degraded mode.`
            : "Every agent step completed without degradation.",
    },
    {
      id: "verdict_approve",
      label: "Recommendation is approve",
      passed: verdict === "APPROVE",
      detail: verdict === "APPROVE" ? "Recommended verdict is approve." : `Recommended verdict is ${verdict.toLowerCase()}; only approvals can be automated.`,
    },
    {
      id: "confidence",
      label: `Confidence at least ${min.toFixed(2)}`,
      passed: input.recommendation.confidence >= min,
      detail: `Confidence is ${input.recommendation.confidence.toFixed(2)}.`,
    },
    {
      id: "no_material_findings",
      label: "No medium or higher findings",
      passed: material.length === 0,
      detail:
        material.length === 0
          ? "No findings at medium severity or above."
          : `${material.length} ${material.length === 1 ? "finding" : "findings"} at medium severity or above.`,
    },
  ];

  return {
    outcome: checks.every((c) => c.passed) ? "AUTO_EXECUTE" : "HUMAN_REQUIRED",
    policyVersion: POLICY_VERSION,
    checks,
  };
}
