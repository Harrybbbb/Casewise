import { Module } from "@nestjs/common";
import { ConfigModule } from "./config/config.module";
import { DatabaseModule } from "./infrastructure/database/database.module";
import { AuditController } from "./modules/audit/audit.controller";
import { AuditService } from "./modules/audit/audit.service";
import { CasesController } from "./modules/cases/cases.controller";
import { CasesService } from "./modules/cases/cases.service";
import { DecisionsController } from "./modules/decisions/decisions.controller";
import { DecisionsService } from "./modules/decisions/decisions.service";
import { HealthController } from "./modules/health/health.controller";
import { HealthService } from "./modules/health/health.service";
import { ReviewEventWriter } from "./modules/reviews/event-sink";
import { ReviewRunnerService } from "./modules/reviews/review-runner.service";
import { ReviewSweeper } from "./modules/reviews/review-sweeper";
import { ReviewsController } from "./modules/reviews/reviews.controller";
import { ReviewsService } from "./modules/reviews/reviews.service";

@Module({
  imports: [ConfigModule, DatabaseModule],
  controllers: [HealthController, CasesController, ReviewsController, DecisionsController, AuditController],
  providers: [
    HealthService,
    CasesService,
    ReviewEventWriter,
    ReviewsService,
    ReviewRunnerService,
    ReviewSweeper,
    DecisionsService,
    AuditService,
  ],
})
export class AppModule {}
