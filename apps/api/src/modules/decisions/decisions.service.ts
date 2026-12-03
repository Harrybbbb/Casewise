import { Inject, Injectable, Logger } from "@nestjs/common";
import { type ActionExecutor, POLICY_ACTOR, POLICY_VERSION } from "@reviewer/agents";
import {
  actionAgreesWith,
  type DecisionAction,
  type DecisionBody,
  type DecisionDto,
  type PolicyEvaluation,
  type Verdict,
} from "@reviewer/contracts";
import type { Prisma } from "@reviewer/db";
import { AppError, notFound } from "../../common/app-error";
import { PrismaService } from "../../infrastructure/database/prisma.service";
import { ReviewEventWriter } from "../reviews/event-sink";

export const LOCAL_ANALYST = "analyst@example.test";

/**
 * The action executor: the only code that writes a Decision. In this app "executing" means recording
 * the decision and closing the review; a real system would call the core banking API here.
 */
@Injectable()
export class DecisionsService implements ActionExecutor {
  private readonly logger = new Logger(DecisionsService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ReviewEventWriter) private readonly writer: ReviewEventWriter,
  ) {}

  /** Called by the supervisor only when policy-v1 returned AUTO_EXECUTE. */
  async executePolicyAction(args: Parameters<ActionExecutor["executePolicyAction"]>[0]): Promise<void> {
    await this.execute({
      reviewId: args.reviewId,
      action: args.action,
      actorType: "POLICY",
      actor: POLICY_ACTOR,
      rationale: "Every policy-v1 check passed; the approval was executed automatically.",
      expectStatus: "RECOMMENDED",
    });
  }

  async recordHuman(reviewId: string, body: DecisionBody): Promise<DecisionDto> {
    return this.execute({
      reviewId,
      action: body.action,
      actorType: "HUMAN",
      actor: `user:${LOCAL_ANALYST}`,
      rationale: body.rationale,
      acknowledgeOverride: body.acknowledgeOverride,
      expectStatus: "AWAITING_HUMAN",
    });
  }

  private async execute(args: {
    reviewId: string;
    action: DecisionAction;
    actorType: "POLICY" | "HUMAN";
    actor: string;
    rationale: string;
    acknowledgeOverride?: boolean;
    expectStatus: "RECOMMENDED" | "AWAITING_HUMAN";
  }): Promise<DecisionDto> {
    const decision = await this.prisma.$transaction(async (tx) => {
      const exists = await tx.review.findUnique({ where: { id: args.reviewId }, select: { id: true } });
      if (!exists) throw notFound("Review");
      let status = await this.writer.lock(tx, args.reviewId); // row lock: one decision per review
      if (status !== args.expectStatus) {
        throw new AppError(409, "REVIEW_NOT_AWAITING_DECISION", `Review is ${status.toLowerCase().replace(/_/g, " ")}, not awaiting a decision.`);
      }
      const review = await tx.review.findUniqueOrThrow({
        where: { id: args.reviewId },
        include: { recommendation: true },
      });
      const verdict = review.recommendation?.verdict as Verdict | undefined;
      const agrees = verdict ? actionAgreesWith(args.action, verdict) : false;
      if (args.actorType === "HUMAN" && !agrees && !args.acknowledgeOverride) {
        throw new AppError(422, "OVERRIDE_NOT_ACKNOWLEDGED", "This decision overrides the recommendation. Tick the acknowledgement to continue.");
      }
      const evaluation = review.policyEvaluation as PolicyEvaluation | null;
      const created = await tx.decision.create({
        data: {
          reviewId: args.reviewId,
          action: args.action,
          actorType: args.actorType,
          actor: args.actor,
          rationale: args.rationale,
          policyVersion: review.policyVersion ?? POLICY_VERSION,
          policyChecks: (evaluation?.checks ?? []) as unknown as Prisma.InputJsonValue,
          agreesWithRecommendation: agrees,
        },
      });
      if (args.actorType === "POLICY") {
        status = await this.writer.appendLocked(tx, args.reviewId, status, { type: "action.executed", action: args.action, actor: args.actor }, args.actor);
      } else {
        status = await this.writer.appendLocked(
          tx,
          args.reviewId,
          status,
          { type: "decision.recorded", action: args.action, actor: args.actor, rationale: args.rationale, agreesWithRecommendation: agrees },
          args.actor,
        );
      }
      await this.writer.appendLocked(tx, args.reviewId, status, { type: "review.closed", finalAction: args.action }, args.actor);
      return created;
    });
    this.logger.log(`decision recorded review=${args.reviewId} action=${args.action} actorType=${args.actorType}`);
    return toDecisionDto(decision);
  }
}

export function toDecisionDto(d: {
  id: string;
  action: string;
  actorType: string;
  actor: string;
  rationale: string;
  policyVersion: string;
  agreesWithRecommendation: boolean;
  createdAt: Date;
}): DecisionDto {
  return {
    id: d.id,
    action: d.action as DecisionAction,
    actorType: d.actorType as "POLICY" | "HUMAN",
    actor: d.actor,
    rationale: d.rationale,
    policyVersion: d.policyVersion,
    agreesWithRecommendation: d.agreesWithRecommendation,
    createdAt: d.createdAt.toISOString(),
  };
}
