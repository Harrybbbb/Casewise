import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Prisma } from "./generated/prisma/client";

export { PrismaClient, Prisma };
export * from "./generated/prisma/enums";

export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

type Tx = Prisma.TransactionClient | PrismaClient;

/**
 * Append one event to a review's append-only log with the next contiguous seq.
 * Serialised per review with a transaction-scoped advisory lock.
 */
export async function appendReviewEvent(
  prisma: PrismaClient,
  reviewId: string,
  event: { type: string; actor: string; payload: Record<string, unknown> },
  tx?: Tx,
) {
  const run = async (db: Prisma.TransactionClient) => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${reviewId}))`;
    const last = await db.reviewEvent.findFirst({ where: { reviewId }, orderBy: { seq: "desc" }, select: { seq: true } });
    return db.reviewEvent.create({
      data: {
        reviewId,
        seq: (last?.seq ?? 0) + 1,
        type: event.type,
        actor: event.actor,
        payload: event.payload as Prisma.InputJsonValue,
      },
    });
  };
  if (tx && "$executeRaw" in tx && !("$transaction" in tx)) return run(tx as Prisma.TransactionClient);
  return prisma.$transaction((t) => run(t));
}
export * from "./samples";
