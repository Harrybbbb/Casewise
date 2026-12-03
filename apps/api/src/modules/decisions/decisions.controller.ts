import { Body, Controller, Inject, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { type DecisionBody, DecisionBody as DecisionSchema } from "@reviewer/contracts";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { DecisionsService } from "./decisions.service";

@Controller("reviews/:reviewId/decision")
export class DecisionsController {
  constructor(@Inject(DecisionsService) private readonly decisions: DecisionsService) {}

  @Post()
  record(@Param("reviewId", ParseUUIDPipe) reviewId: string, @Body(new ZodValidationPipe(DecisionSchema)) body: DecisionBody) {
    return this.decisions.recordHuman(reviewId, body);
  }
}
