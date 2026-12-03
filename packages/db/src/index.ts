import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Prisma } from "./generated/prisma/client";

export { PrismaClient, Prisma };
export * from "./generated/prisma/enums";

export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

/**
 * Append one event to a review's append-only log with the next contiguous seq.
 * The caller must hold the review row lock (SELECT ... FOR UPDATE) inside the same transaction.
 */
export async function appendReviewEvent(
  tx: Prisma.TransactionClient,
  reviewId: string,
  event: { type: string; actor: string; payload: Record<string, unknown> },
) {
  const last = await tx.reviewEvent.findFirst({ where: { reviewId }, orderBy: { seq: "desc" }, select: { seq: true } });
  return tx.reviewEvent.create({
    data: {
      reviewId,
      seq: (last?.seq ?? 0) + 1,
      type: event.type,
      actor: event.actor,
      payload: event.payload as Prisma.InputJsonValue,
    },
  });
}

export * from "./samples";
