import { Inject, Injectable, Logger } from "@nestjs/common";
import { createLlmProvider, type GuardedLlmProvider, POLICY_VERSION, runReview, sha256 } from "@reviewer/agents";
import { type AutonomyMode, OPEN_REVIEW_STATUSES } from "@reviewer/contracts";
import type { Prisma } from "@reviewer/db";
import { AppError, notFound } from "../../common/app-error";
import { APP_ENV, type AppEnv } from "../../config/config.module";
import { PrismaService } from "../../infrastructure/database/prisma.service";
import { DecisionsService } from "../decisions/decisions.service";
import { ReviewEventWriter } from "./event-sink";

/**
 * Runs reviews in-process. The boundary is already a worker boundary: it receives a reviewId,
 * loads state from the DB and only talks to packages/agents and Prisma.
 */
@Injectable()
export class ReviewRunnerService {
  private readonly logger = new Logger(ReviewRunnerService.name);
  readonly llm: GuardedLlmProvider;
  private readonly inflight = new Set<Promise<unknown>>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ReviewEventWriter) private readonly writer: ReviewEventWriter,
    @Inject(DecisionsService) private readonly decisions: DecisionsService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {
    const modelLog = new Logger("ModelCalls");
    this.llm = createLlmProvider({
      useFakeLlm: env.USE_FAKE_LLM,
      openaiApiKey: env.OPENAI_API_KEY,
      openaiModel: env.OPENAI_MODEL,
      requestTimeoutMs: env.LLM_REQUEST_TIMEOUT_MS,
      guardrails: {
        maxConcurrency: env.LLM_MAX_CONCURRENCY,
        breakerThreshold: env.LLM_CIRCUIT_BREAKER_THRESHOLD,
        maxStringChars: env.LLM_MAX_FIELD_CHARS,
        // metadata only: never the prompt, the case data or the reply
        onCall: (r) =>
          (r.outcome === "ok" ? modelLog.log.bind(modelLog) : modelLog.warn.bind(modelLog))(
            `task=${r.task} provider=${r.provider} ms=${r.durationMs} outcome=${r.outcome}${r.errorName ? ` error=${r.errorName}` : ""}`,
          ),
      },
    });
    this.logger.log(`model provider: ${this.llm.name}`);
  }

  /** Create a QUEUED review with a snapshot of the case and start it without awaiting. */
  async start(caseId: string, mode: AutonomyMode): Promise<{ reviewId: string }> {
    const c = await this.prisma.case.findUnique({ where: { id: caseId } });
    if (!c) throw notFound("Case");
    // One open review per case: the index enforces it; this check gives a clear answer first.
    const open = await this.prisma.review.findFirst({
      where: { caseId, status: { in: OPEN_REVIEW_STATUSES } },
      select: { id: true, status: true },
    });
    if (open) throw openReviewError(open.id, open.status);
    const snapshot = c.data as unknown;
    const caseSnapshotHash = sha256(snapshot);

    let reviewId: string;
    try {
      reviewId = await this.prisma.$transaction(async (tx) => {
        const review = await tx.review.create({
          data: {
            caseId,
            autonomyMode: mode,
            policyVersion: POLICY_VERSION,
            caseSnapshot: snapshot as Prisma.InputJsonValue,
            caseSnapshotHash,
          },
        });
        await this.writer.lock(tx, review.id);
        await this.writer.appendLocked(
          tx,
          review.id,
          "QUEUED",
          { type: "review.created", autonomyMode: mode, policyVersion: POLICY_VERSION, caseSnapshotHash },
          "supervisor",
        );
        return review.id;
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        // lost a race with another start request
        const winner = await this.prisma.review.findFirst({
          where: { caseId, status: { in: OPEN_REVIEW_STATUSES } },
          select: { id: true, status: true },
        });
        throw openReviewError(winner?.id ?? null, winner?.status ?? "RUNNING");
      }
      throw err;
    }

    const run = this.run(reviewId, mode, snapshot).finally(() => this.inflight.delete(run));
    this.inflight.add(run);
    this.logger.log(`review started review=${reviewId} case=${caseId} mode=${mode}`);
    return { reviewId };
  }

  private async run(reviewId: string, mode: AutonomyMode, snapshot: unknown) {
    try {
      const outcome = await runReview(
        { reviewId, mode, caseSnapshot: snapshot },
        {
          sink: this.writer.sinkFor(reviewId),
          llm: this.llm,
          executor: this.decisions,
          deadlineMs: this.env.REVIEW_DEADLINE_MS,
          allowFaultInjection: this.env.ALLOW_FAULT_INJECTION,
          autonomyEnabled: this.env.AUTONOMY_ENABLED,
          minConfidence: this.env.AUTO_APPROVE_MIN_CONFIDENCE,
          simulatedLatency: this.env.USE_FAKE_LLM && this.env.MOCK_LATENCY ? [300, 900] : undefined,
          // real model calls are slower than the fake: double the per-attempt timeouts (10 s / 16 s)
          timeoutScale: this.env.USE_FAKE_LLM ? 1 : 2,
          maxModelCalls: this.env.LLM_MAX_CALLS_PER_REVIEW,
        },
      );
      this.logger.log(`review finished review=${reviewId} status=${outcome.status}`);
    } catch (err) {
      this.logger.error(`review crashed review=${reviewId} (${err instanceof Error ? err.name : "unknown"})`);
      try {
        await this.writer.emit(reviewId, { type: "review.failed", reason: "internal error" }, "supervisor");
      } catch {
        /* already terminal */
      }
    }
  }

  /** For tests and graceful shutdown. */
  async drain() {
    await Promise.allSettled([...this.inflight]);
  }
}

function openReviewError(reviewId: string | null, status: string): AppError {
  return status === "AWAITING_HUMAN"
    ? new AppError(409, "REVIEW_AWAITING_DECISION", "This case already has a review waiting for a decision. Record that decision first.", { reviewId })
    : new AppError(409, "REVIEW_ALREADY_ACTIVE", "A review is already running for this case.", { reviewId });
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; message?: string; meta?: unknown };
  return e?.code === "P2002" || /one_open_review|unique constraint/i.test(e?.message ?? "") || JSON.stringify(e?.meta ?? "").includes("23505");
}
