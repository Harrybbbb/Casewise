import { z } from "zod";

export const ApiErrorCode = z.enum([
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "REVIEW_ALREADY_ACTIVE",
  "REVIEW_AWAITING_DECISION",
  "REVIEW_NOT_AWAITING_DECISION",
  "OVERRIDE_NOT_ACKNOWLEDGED",
  "CASE_REFERENCE_TAKEN",
  "PAYLOAD_TOO_LARGE",
  "INTERNAL",
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCode>;

export const ApiError = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;

export interface ValidationIssue {
  path: string;
  message: string;
}

/** Map zod issues to "a.b[0].c" style paths for display. */
export function issuesToPaths(issues: { path: PropertyKey[]; message: string }[]): ValidationIssue[] {
  return issues.map((i) => ({
    path:
      i.path
        .map((p, idx) => (typeof p === "number" ? `[${p}]` : idx === 0 ? String(p) : `.${String(p)}`))
        .join("") || "(root)",
    message: i.message,
  }));
}
