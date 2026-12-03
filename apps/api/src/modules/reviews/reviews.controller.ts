import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { type StartReviewBody, StartReviewBody as StartReviewSchema } from "@reviewer/contracts";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { ReviewRunnerService } from "./review-runner.service";
import { ReviewsService } from "./reviews.service";

@Controller()
export class ReviewsController {
  constructor(
    @Inject(ReviewsService) private readonly reviews: ReviewsService,
    @Inject(ReviewRunnerService) private readonly runner: ReviewRunnerService,
  ) {}

  @Post("cases/:caseId/reviews")
  @HttpCode(202)
  start(
    @Param("caseId", ParseUUIDPipe) caseId: string,
    @Body(new ZodValidationPipe(StartReviewSchema)) body: StartReviewBody,
  ) {
    return this.runner.start(caseId, body.autonomyMode);
  }

  @Get("reviews/:reviewId")
  get(@Param("reviewId", ParseUUIDPipe) reviewId: string) {
    return this.reviews.get(reviewId);
  }

  @Get("reviews/:reviewId/events")
  events(@Param("reviewId", ParseUUIDPipe) reviewId: string, @Query("afterSeq") afterSeq?: string) {
    return this.reviews.events(reviewId, Number(afterSeq) || 0);
  }

  @Get("queue")
  queue() {
    return this.reviews.queue();
  }
}
