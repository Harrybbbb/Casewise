import { Inject, Injectable } from "@nestjs/common";
import {
  AGENT_META,
  type AgentId,
  type AgentStepDto,
  type AutonomyMode,
  type CustomerType,
  type OnboardingCase,
  type PolicyEvaluation,
  type QueueItem,
  type RecommendationDto,
  type ReviewDetail,
  type ReviewEventDto,
  type ReviewStatus,
  type ReviewSummary,
  type Verdict,
} from "@reviewer/contracts";
import { notFound } from "../../common/app-error";
import { PrismaService } from "../../infrastructure/database/prisma.service";
import { toDecisionDto } from "../decisions/decisions.service";

const AGENT_ORDER = Object.keys(AGENT_META) as AgentId[];

export function toEventDto(e: {
  id: bigint;
  reviewId: string;
  seq: number;
  type: string;
  actor: string;
  payload: unknown;
  createdAt: Date;
}): ReviewEventDto {
  return {
    id: e.id.toString(),
    reviewId: e.reviewId,
    seq: e.seq,
    type: e.type,
    actor: e.actor,
    payload: (e.payload ?? {}) as Record<string, unknown>,
    createdAt: e.createdAt.toISOString(),
  };
}

type ReviewRow = {
  id: string;
  caseId: string;
  status: string;
  autonomyMode: string;
  policyVersion: string;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  recommendation?: { verdict: string } | null;
  decision?: { action: string; actor: string } | null;
};

export function toReviewSummary(r: ReviewRow): ReviewSummary {
  return {
    id: r.id,
    caseId: r.caseId,
    status: r.status as ReviewStatus,
    autonomyMode: r.autonomyMode as AutonomyMode,
    policyVersion: r.policyVersion,
    createdAt: r.createdAt.toISOString(),
    startedAt: r.startedAt?.toISOString() ?? null,
    finishedAt: r.finishedAt?.toISOString() ?? null,
    verdict: (r.recommendation?.verdict as Verdict) ?? null,
    decisionAction: r.decision?.action ?? null,
    decidedBy: r.decision?.actor ?? null,
  };
}

@Injectable()
export class ReviewsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async get(reviewId: string): Promise<ReviewDetail> {
    const r = await this.prisma.review.findUnique({
      where: { id: reviewId },
      include: {
        case: true,
        steps: true,
        events: { orderBy: { seq: "asc" } },
        recommendation: true,
        decision: true,
      },
    });
    if (!r) throw notFound("Review");
    const steps: AgentStepDto[] = r.steps
      .map((s) => ({
        agentId: s.agentId as AgentId,
        stage: s.stage,
        status: s.status,
        attempts: s.attempts,
        output: s.output ?? null,
        errorKind: s.errorKind,
        durationMs: s.durationMs,
        degraded: s.degraded,
      }))
      .sort((a, b) => AGENT_ORDER.indexOf(a.agentId) - AGENT_ORDER.indexOf(b.agentId));
    const rec: RecommendationDto | null = r.recommendation
      ? {
          verdict: r.recommendation.verdict as Verdict,
          ruleFloor: r.recommendation.ruleFloor as Verdict,
          confidence: Number(r.recommendation.confidence),
          summary: r.recommendation.summary,
          reasons: r.recommendation.reasons as RecommendationDto["reasons"],
          inputsHash: r.recommendation.inputsHash,
          createdAt: r.recommendation.createdAt.toISOString(),
        }
      : null;
    return {
      ...toReviewSummary(r),
      caseSnapshot: r.caseSnapshot as OnboardingCase,
      caseSnapshotHash: r.caseSnapshotHash,
      failureReason: r.failureReason,
      case: { id: r.case.id, reference: r.case.reference, displayName: r.case.displayName, customerType: r.case.customerType as CustomerType },
      steps,
      events: r.events.map(toEventDto),
      recommendation: rec,
      policy: (r.policyEvaluation as PolicyEvaluation | null) ?? null,
      decision: r.decision ? toDecisionDto(r.decision) : null,
    };
  }

  async events(reviewId: string, afterSeq = 0): Promise<ReviewEventDto[]> {
    const exists = await this.prisma.review.findUnique({ where: { id: reviewId }, select: { id: true } });
    if (!exists) throw notFound("Review");
    const rows = await this.prisma.reviewEvent.findMany({ where: { reviewId, seq: { gt: afterSeq } }, orderBy: { seq: "asc" } });
    return rows.map(toEventDto);
  }

  async queue(): Promise<QueueItem[]> {
    const rows = await this.prisma.review.findMany({
      where: { status: "AWAITING_HUMAN" },
      orderBy: { createdAt: "asc" },
      include: { case: true, recommendation: true, steps: { select: { output: true } } },
    });
    return rows.map((r) => {
      const policy = r.policyEvaluation as PolicyEvaluation | null;
      const findingCounts: Record<string, number> = {};
      for (const s of r.steps) {
        for (const f of ((s.output as { findings?: { severity: string }[] } | null)?.findings ?? [])) {
          findingCounts[f.severity] = (findingCounts[f.severity] ?? 0) + 1;
        }
      }
      return {
        reviewId: r.id,
        caseId: r.caseId,
        caseRef: r.case.reference,
        applicant: r.case.displayName,
        verdict: (r.recommendation?.verdict as Verdict) ?? null,
        reasons: (policy?.checks ?? []).filter((c) => !c.passed).map((c) => c.detail),
        failedChecks: (policy?.checks ?? []).filter((c) => !c.passed).map((c) => c.id),
        findingCounts,
        autonomyMode: r.autonomyMode as AutonomyMode,
        waitingSince: (r.finishedAt ?? r.createdAt).toISOString(),
      };
    });
  }
}
