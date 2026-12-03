import { createPrismaClient, PrismaClient } from "@reviewer/db";

/** DI token for the Prisma client. */
export abstract class PrismaService extends PrismaClient {}

export const prismaProvider = {
  provide: PrismaService,
  useFactory: () => createPrismaClient() as PrismaService,
};
