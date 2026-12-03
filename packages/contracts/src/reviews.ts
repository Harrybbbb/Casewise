import { z } from "zod";
import { AgentId, StepStatus, Verdict } from "./agents";
import { CustomerType, OnboardingCase } from "./case";
import { DecisionDto, PolicyEvaluation, RecommendationDto } from "./decisions";

export const AutonomyMode = z.enum(["HUMAN_APPROVAL_REQUIRED", "HUMAN_REVIEW_ON_EXCEPTION"]);
export type AutonomyMode = z.infer<typeof AutonomyMode>;

export const ReviewStatus = z.enum([
  "QUEUED",
  "RUNNING",
  "RECOMMENDED",
  "AWAITING_HUMAN",
  "AUTO_DECIDED",
  "CLOSED",
  "FAILED",
  "SUPERSEDED",
]);
export type ReviewStatus = z.infer<typeof ReviewStatus>;

export const TERMINAL_RUN_STATUSES: ReviewStatus[] = ["AWAITING_HUMAN", "AUTO_DECIDED", "CLOSED", "FAILED", "SUPERSEDED"];

/** A case may have at most one review in these statuses (enforced by the one_open_review index). */
export const OPEN_REVIEW_STATUSES: ReviewStatus[] = ["QUEUED", "RUNNING", "RECOMMENDED", "AWAITING_HUMAN"];

export const StartReviewBody = z.object({ autonomyMode: AutonomyMode });
export type StartReviewBody = z.infer<typeof StartReviewBody>;

export const AgentStepDto = z.object({
  agentId: AgentId,
  stage: z.number(),
  status: StepStatus,
  attempts: z.number(),
  output: z.unknown().nullable(),
  errorKind: z.string().nullable(),
  durationMs: z.number().nullable(),
  degraded: z.boolean(),
});
export type AgentStepDto = z.infer<typeof AgentStepDto>;

export const ReviewEventDto = z.object({
  id: z.string(),
  reviewId: z.string(),
  seq: z.number(),
  type: z.string(),
  actor: z.string(),
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});
export type ReviewEventDto = z.infer<typeof ReviewEventDto>;

export interface ReviewSummary {
  id: string;
  caseId: string;
  status: ReviewStatus;
  autonomyMode: AutonomyMode;
  policyVersion: string;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  verdict: Verdict | null;
  decisionAction: string | null;
  decidedBy: string | null;
}

export interface ReviewDetail extends ReviewSummary {
  caseSnapshot: OnboardingCase;
  caseSnapshotHash: string;
  failureReason: string | null;
  case: { id: string; reference: string; displayName: string; customerType: CustomerType };
  steps: AgentStepDto[];
  events: ReviewEventDto[];
  recommendation: RecommendationDto | null;
  policy: PolicyEvaluation | null;
  decision: DecisionDto | null;
}

export interface CaseListItem {
  id: string;
  reference: string;
  displayName: string;
  customerType: CustomerType;
  country: string;
  source: string;
  createdAt: string;
  updatedAt: string;
  lastReview: { id: string; status: ReviewStatus; verdict: Verdict | null } | null;
}

export interface CaseDetail {
  id: string;
  reference: string;
  displayName: string;
  customerType: CustomerType;
  source: string;
  createdAt: string;
  data: OnboardingCase;
  reviews: ReviewSummary[];
  latest: {
    id: string;
    status: ReviewStatus;
    verdict: Verdict | null;
    confidence: number | null;
    findingCounts: Record<string, number>;
  } | null;
}

export interface QueueItem {
  reviewId: string;
  caseId: string;
  caseRef: string;
  applicant: string;
  verdict: Verdict | null;
  reasons: string[];
  failedChecks: string[];
  findingCounts: Record<string, number>;
  autonomyMode: AutonomyMode;
  waitingSince: string;
}

export interface SampleCaseInfo {
  reference: string;
  applicant: string;
  description: string;
  loaded: boolean;
  caseId: string | null;
}

export interface AppConfigDto {
  defaultAutonomyMode: AutonomyMode;
  autonomyEnabled: boolean;
  autoApproveMinConfidence: number;
  policyVersion: string;
  faultInjection: boolean;
  llmProvider: string;
  llmCircuitOpen: boolean;
}
