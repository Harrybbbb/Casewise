import { Controller, Get, Inject } from "@nestjs/common";
import { POLICY_VERSION } from "@reviewer/agents";
import type { AppConfigDto } from "@reviewer/contracts";
import { APP_ENV, type AppEnv } from "../../config/config.module";
import { ReviewRunnerService } from "../reviews/review-runner.service";
import { HealthService } from "./health.service";

@Controller()
export class HealthController {
  constructor(
    @Inject(HealthService) private readonly health: HealthService,
    @Inject(APP_ENV) private readonly env: AppEnv,
    @Inject(ReviewRunnerService) private readonly runner: ReviewRunnerService,
  ) {}

  @Get("health")
  check() {
    return this.health.check();
  }

  /** Non-secret runtime settings shown on the Policies page. */
  @Get("config")
  config(): AppConfigDto {
    return {
      defaultAutonomyMode: this.env.DEFAULT_AUTONOMY_MODE,
      autonomyEnabled: this.env.AUTONOMY_ENABLED,
      autoApproveMinConfidence: this.env.AUTO_APPROVE_MIN_CONFIDENCE,
      policyVersion: POLICY_VERSION,
      faultInjection: this.env.ALLOW_FAULT_INJECTION,
      llmProvider: this.runner.llm.name,
      llmCircuitOpen: this.runner.llm.circuitOpen,
    };
  }
}
