import { z } from "zod";
import { Severity, Verdict } from "@reviewer/contracts";

/** Structured-output tasks the agents may ask a model to do. Each has a fixed response schema. */
export const NameCompareResponse = z.object({
  result: z.enum(["MATCH", "VARIANT", "MISMATCH"]),
  rationale: z.string(),
});
export const FreeTextRiskResponse = z.object({
  relevant: z.boolean(),
  severity: Severity,
  reason: z.string(),
});
export const RecommendationDraft = z.object({
  verdict: Verdict,
  confidence: z.number().min(0).max(1),
  summary: z.string().max(400),
  reasons: z.array(z.object({ text: z.string(), findingIds: z.array(z.string()) })).min(1),
});

export interface LlmTasks {
  "identity.name_compare": { input: { formName: string; documentName: string }; output: z.infer<typeof NameCompareResponse> };
  "risk.free_text": {
    input: { field: "adverseMediaNote" | "sourceOfFunds"; text: string };
    output: z.infer<typeof FreeTextRiskResponse>;
  };
  "recommendation.explain": {
    input: {
      caseRef: string;
      ruleFloor: z.infer<typeof Verdict>;
      inputsMissing: string[];
      findings: { id: string; code: string; severity: string; title: string; detail: string }[];
    };
    output: z.infer<typeof RecommendationDraft>;
  };
}
export type LlmTask = keyof LlmTasks;

export interface LlmRequest<K extends LlmTask> {
  task: K;
  /** Instructions. Case data never goes here; it goes in `input` as quoted data. */
  system: string;
  input: LlmTasks[K]["input"];
  schema: z.ZodType<LlmTasks[K]["output"]>;
  signal?: AbortSignal;
}

/** Returns unvalidated output; the calling agent validates it with the schema. */
export interface LlmProvider {
  readonly name: string;
  complete<K extends LlmTask>(req: LlmRequest<K>): Promise<unknown>;
}
