import { z } from "zod";
import { Verdict } from "./agents";

export const PolicyCheckId = z.enum([
  "mode",
  "kill_switch",
  "all_steps_ok",
  "verdict_approve",
  "confidence",
  "no_material_findings",
]);
export type PolicyCheckId = z.infer<typeof PolicyCheckId>;

export const PolicyCheck = z.object({ id: PolicyCheckId, label: z.string(), passed: z.boolean(), detail: z.string() });
export type PolicyCheck = z.infer<typeof PolicyCheck>;

export const PolicyEvaluation = z.object({
  outcome: z.enum(["AUTO_EXECUTE", "HUMAN_REQUIRED"]),
  policyVersion: z.string(),
  checks: z.array(PolicyCheck),
});
export type PolicyEvaluation = z.infer<typeof PolicyEvaluation>;

export const DecisionAction = z.enum(["APPROVE", "REJECT", "REFER_FURTHER"]);
export type DecisionAction = z.infer<typeof DecisionAction>;

export const DecisionBody = z.object({
  action: DecisionAction,
  rationale: z.string().trim().min(10, "Rationale must be at least 10 characters"),
  acknowledgeOverride: z.boolean().optional(),
});
export type DecisionBody = z.infer<typeof DecisionBody>;

export interface RecommendationDto {
  verdict: Verdict;
  ruleFloor: Verdict;
  confidence: number;
  summary: string;
  reasons: { text: string; findingIds: string[] }[];
  inputsHash: string;
  createdAt: string;
}

export interface DecisionDto {
  id: string;
  action: DecisionAction;
  actorType: "POLICY" | "HUMAN";
  actor: string;
  rationale: string;
  policyVersion: string;
  agreesWithRecommendation: boolean;
  createdAt: string;
}

/** Does a human/policy action agree with the recommended verdict? */
export function actionAgreesWith(action: DecisionAction, verdict: Verdict): boolean {
  return (
    (action === "APPROVE" && verdict === "APPROVE") ||
    (action === "REJECT" && verdict === "REJECT") ||
    (action === "REFER_FURTHER" && verdict === "REFER")
  );
}
