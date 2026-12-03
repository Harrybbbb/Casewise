import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../infrastructure/database/prisma.service";
import { toEventDto } from "../reviews/reviews.service";

const PAGE = 50;

@Injectable()
export class AuditService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(filter: { type?: string; actor?: string; cursor?: string }) {
    const rows = await this.prisma.reviewEvent.findMany({
      where: {
        ...(filter.type ? { type: filter.type } : {}),
        ...(filter.actor ? { actor: { startsWith: filter.actor } } : {}),
        ...(filter.cursor && /^\d+$/.test(filter.cursor) ? { id: { lt: BigInt(filter.cursor) } } : {}),
      },
      orderBy: { id: "desc" },
      take: PAGE + 1,
      include: { review: { select: { case: { select: { reference: true } } } } },
    });
    const page = rows.slice(0, PAGE);
    return {
      items: page.map((r) => ({ ...toEventDto(r), caseRef: r.review.case.reference })),
      nextCursor: rows.length > PAGE ? page[page.length - 1]!.id.toString() : null,
    };
  }
}
