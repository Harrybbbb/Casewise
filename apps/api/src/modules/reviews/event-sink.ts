import { Inject, Injectable } from "@nestjs/common";
import { AGENT_META, type AgentId, type ReviewEvent, type ReviewStatus } from "@reviewer/contracts";
import { type EventSink, transition } from "@reviewer/agents";
import { appendReviewEvent, type Prisma } from "@reviewer/db";
import { PrismaService } from "../../infrastructure/database/prisma.service";

type Tx = Prisma.TransactionClient;
const json = (v: unknown) => v as Prisma.InputJsonValue;

/**
 * Writes review events (append-only) and projects them into reviews / agent_steps / recommendations
 * in the same transaction, under a row lock on the review. Status changes go through transition(),
 * so an illegal event is rejected before anything is written.
 */
@Injectable()
export class ReviewEventWriter {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Lock the review row for the rest of the transaction and return its status. */
  async lock(tx: Tx, reviewId: string): Promise<ReviewStatus> {
    const rows = await tx.$queryRaw<{ status: ReviewStatus }[]>`
      SELECT status FROM reviews WHERE id = ${reviewId}::uuid FOR UPDATE`;
    if (!rows[0]) throw new Error(`review ${reviewId} not found`);
    return rows[0].status;
  }

  async emit(reviewId: string, event: ReviewEvent, actor: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const status = await this.lock(tx, reviewId);
      await this.appendLocked(tx, reviewId, status, event, actor);
    });
  }

  /** Append + project. Caller holds the lock and passes the current status; returns the new status. */
  async appendLocked(tx: Tx, reviewId: string, status: ReviewStatus, event: ReviewEvent, actor: string) {
    const next = transition(status, event.type);
    const { type, ...payload } = event;
    await appendReviewEvent(tx, reviewId, { type, actor, payload });
    await this.project(tx, reviewId, event);
    const finishing = ["review.awaiting_human", "action.executed", "review.failed"].includes(type);
    if (next !== status || finishing) {
      await tx.review.update({
        where: { id: reviewId },
        data: {
          status: next,
          ...(type === "review.planned" ? { startedAt: new Date() } : {}),
          ...(finishing ? { finishedAt: new Date() } : {}),
          ...(event.type === "review.failed" ? { failureReason: event.reason } : {}),
        },
      });
    }
    return next;
  }

  private async project(tx: Tx, reviewId: string, e: ReviewEvent) {
    const step = (agentId: AgentId, data: Prisma.AgentStepUpdateInput) =>
      tx.agentStep.update({ where: { reviewId_agentId: { reviewId, agentId } }, data });
    switch (e.type) {
      case "review.planned":
        await tx.agentStep.createMany({
          data: (Object.keys(AGENT_META) as AgentId[]).map((agentId) => ({ reviewId, agentId, stage: AGENT_META[agentId].stage })),
          skipDuplicates: true,
        });
        return;
      case "step.started":
        await step(e.agentId, { status: "RUNNING", attempts: e.attempt });
        return;
      case "step.attempt_failed":
        await step(e.agentId, { errorKind: e.kind });
        return;
      case "step.completed":
        await step(e.agentId, {
          status: "COMPLETED",
          attempts: e.attempts,
          durationMs: e.durationMs,
          output: json(e.output),
          degraded: e.degraded ?? false,
        });
        return;
      case "step.failed":
        await step(e.agentId, { status: "FAILED", attempts: e.attempts, errorKind: e.kind });
        return;
      case "recommendation.produced":
        await tx.recommendation.create({
          data: {
            reviewId,
            verdict: e.verdict,
            ruleFloor: e.ruleFloor,
            confidence: e.confidence,
            summary: e.summary,
            reasons: json(e.reasons),
            inputsHash: e.inputsHash,
          },
        });
        return;
      case "policy.evaluated":
        await tx.review.update({
          where: { id: reviewId },
          data: { policyEvaluation: json({ outcome: e.outcome, policyVersion: e.policyVersion, checks: e.checks }) },
        });
        return;
      case "review.failed":
        // any step still pending/running is marked failed so the trace never shows a stuck spinner
        await tx.agentStep.updateMany({
          where: { reviewId, status: { in: ["PENDING", "RUNNING"] } },
          data: { status: "FAILED", errorKind: "INTERRUPTED" },
        });
        return;
      default:
        return;
    }
  }

  /** Adapter for the pure agent runtime. */
  sinkFor(reviewId: string): EventSink {
    return { emit: (event, actor) => this.emit(reviewId, event, actor) };
  }
}
