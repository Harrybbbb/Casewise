import { Inject, Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import { PrismaService } from "../../infrastructure/database/prisma.service";
import { ReviewEventWriter } from "./event-sink";

const STALE_AFTER_MS = 2 * 60_000;

/** On boot, reviews left mid-run by a crash or restart are marked FAILED { reason: "interrupted" }. */
@Injectable()
export class ReviewSweeper implements OnApplicationBootstrap {
  private readonly logger = new Logger(ReviewSweeper.name);
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ReviewEventWriter) private readonly writer: ReviewEventWriter,
  ) {}

  async onApplicationBootstrap() {
    await this.sweep().catch((err) => this.logger.warn(`sweep skipped (${err instanceof Error ? err.name : "error"})`));
  }

  async sweep(olderThanMs = STALE_AFTER_MS): Promise<number> {
    const stale = await this.prisma.review.findMany({
      where: { status: { in: ["QUEUED", "RUNNING", "RECOMMENDED"] }, createdAt: { lt: new Date(Date.now() - olderThanMs) } },
      select: { id: true },
    });
    for (const r of stale) {
      await this.writer.emit(r.id, { type: "review.failed", reason: "interrupted" }, "supervisor").catch(() => undefined);
    }
    if (stale.length) this.logger.warn(`marked ${stale.length} interrupted review(s) as failed`);
    return stale.length;
  }
}
