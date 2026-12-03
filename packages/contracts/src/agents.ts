import { z } from "zod";
import { Finding } from "./findings";

export const AgentId = z.enum(["document-completeness", "identity-consistency", "risk-indicator", "recommendation"]);
export type AgentId = z.infer<typeof AgentId>;

export const SPECIALIST_IDS = ["document-completeness", "identity-consistency", "risk-indicator"] as const;

export const StepStatus = z.enum(["PENDING", "RUNNING", "COMPLETED", "FAILED", "SKIPPED"]);
export type StepStatus = z.infer<typeof StepStatus>;

export const AgentErrorKind = z.enum(["TIMEOUT", "EXCEPTION", "INVALID_OUTPUT"]);
export type AgentErrorKind = z.infer<typeof AgentErrorKind>;

export const AgentResult = <T extends z.ZodTypeAny>(output: T) =>
  z.object({
    agentId: AgentId,
    status: z.enum(["COMPLETED", "FAILED"]),
    output: output.optional(),
    attempts: z.number().int().min(0),
    durationMs: z.number().int(),
    degraded: z.boolean().optional(),
    error: z.object({ kind: AgentErrorKind, message: z.string() }).optional(),
  });

export interface AgentResultOf<O> {
  agentId: AgentId;
  status: "COMPLETED" | "FAILED";
  output?: O;
  attempts: number;
  durationMs: number;
  degraded?: boolean;
  error?: { kind: AgentErrorKind; message: string };
}

export const DocumentCompletenessOutput = z.object({
  required: z.array(z.object({ requirement: z.string(), satisfiedBy: z.string().nullable() })),
  findings: z.array(Finding),
  complete: z.boolean(),
});
export type DocumentCompletenessOutput = z.infer<typeof DocumentCompletenessOutput>;

export const IdentityConsistencyOutput = z.object({
  comparisons: z.array(
    z.object({
      field: z.enum(["fullName", "dateOfBirth", "address"]),
      formValue: z.string(),
      documentId: z.string(),
      documentValue: z.string(),
      result: z.enum(["MATCH", "VARIANT", "MISMATCH", "NOT_AVAILABLE"]),
    }),
  ),
  findings: z.array(Finding),
  consistent: z.boolean(),
});
export type IdentityConsistencyOutput = z.infer<typeof IdentityConsistencyOutput>;

export const RiskLevel = z.enum(["LOW", "MEDIUM", "HIGH", "PROHIBITED"]);
export const RiskIndicatorOutput = z.object({
  screenedNames: z.array(z.string()),
  findings: z.array(Finding),
  riskLevel: RiskLevel,
});
export type RiskIndicatorOutput = z.infer<typeof RiskIndicatorOutput>;

export const Verdict = z.enum(["APPROVE", "REJECT", "REFER"]);
export type Verdict = z.infer<typeof Verdict>;
export const VERDICT_RANK: Record<Verdict, number> = { APPROVE: 0, REFER: 1, REJECT: 2 };

export const RecommendationOutput = z.object({
  verdict: Verdict,
  confidence: z.number().min(0).max(1),
  summary: z.string().max(400),
  reasons: z.array(z.object({ text: z.string(), findingIds: z.array(z.string()) })).min(1),
  ruleFloor: Verdict,
  inputsMissing: z.array(AgentId),
  llmVerdict: Verdict.optional(),
  degraded: z.boolean().optional(),
});
export type RecommendationOutput = z.infer<typeof RecommendationOutput>;

export const RecommendationInput = z.object({
  caseRef: z.string(),
  documents: AgentResult(DocumentCompletenessOutput),
  identity: AgentResult(IdentityConsistencyOutput),
  risk: AgentResult(RiskIndicatorOutput),
  // synthetic findings added by the supervisor, e.g. AGENT_UNAVAILABLE for a failed specialist
  syntheticFindings: z.array(Finding).default([]),
});
export type RecommendationInput = z.infer<typeof RecommendationInput>;

export const AGENT_META: Record<AgentId, { name: string; goal: string; stage: number }> = {
  "document-completeness": {
    name: "Document completeness",
    goal: "Decide whether the case has every document policy requires, and whether each is usable.",
    stage: 1,
  },
  "identity-consistency": {
    name: "Identity consistency",
    goal: "Decide whether the identity on the form matches the identity on the documents.",
    stage: 1,
  },
  "risk-indicator": {
    name: "Risk indicators",
    goal: "Identify financial-crime risk signals and rate the applicant's risk level.",
    stage: 1,
  },
  recommendation: {
    name: "Recommendation",
    goal: "Combine the specialists' findings into one verdict with a grounded explanation.",
    stage: 2,
  },
};
