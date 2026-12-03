import { z } from "zod";

export const Severity = z.enum(["INFO", "LOW", "MEDIUM", "HIGH", "CRITICAL"]);
export type Severity = z.infer<typeof Severity>;

export const SEVERITY_RANK: Record<Severity, number> = { INFO: 0, LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

export const FindingCode = z.enum([
  // documents
  "DOC_MISSING_REQUIRED",
  "DOC_EXPIRED",
  "DOC_STALE_PROOF_OF_ADDRESS",
  "DOC_UNREADABLE",
  // identity
  "ID_NAME_MISMATCH",
  "ID_NAME_VARIANT",
  "ID_DOB_MISMATCH",
  "ID_ADDRESS_MISMATCH",
  // risk
  "RISK_SANCTIONS_MATCH",
  "RISK_PEP",
  "RISK_HIGH_RISK_JURISDICTION",
  "RISK_ADVERSE_MEDIA",
  "RISK_CASH_INTENSIVE",
  "RISK_SOURCE_OF_FUNDS_UNCLEAR",
  "RISK_VOLUME_INCOME_MISMATCH",
  "RISK_SUSPICIOUS_FREE_TEXT",
  // runtime
  "AGENT_UNAVAILABLE",
]);
export type FindingCode = z.infer<typeof FindingCode>;

export const Evidence = z.object({
  path: z.string(),
  observed: z.string(),
  expected: z.string().optional(),
});
export type Evidence = z.infer<typeof Evidence>;

export const Finding = z.object({
  id: z.string(),
  code: FindingCode,
  severity: Severity,
  title: z.string(),
  detail: z.string(),
  evidence: z.array(Evidence).min(1),
});
export type Finding = z.infer<typeof Finding>;
