import path from "node:path";
import { config } from "dotenv";
import { createPrismaClient, loadSampleCases } from "../src";
import type { Prisma } from "../src";

config({ path: path.resolve(__dirname, "../../../.env") });

async function main() {
  const prisma = createPrismaClient();
  const cases = loadSampleCases(path.resolve(__dirname, "cases"));
  for (const c of cases) {
    await prisma.case.upsert({
      where: { reference: c.reference },
      update: { data: c as unknown as Prisma.InputJsonValue, displayName: c.profile.fullName },
      create: {
        reference: c.reference,
        customerType: c.customerType,
        displayName: c.profile.fullName,
        data: c as unknown as Prisma.InputJsonValue,
        source: "seed",
      },
    });
  }
  console.log(`Seeded ${cases.length} synthetic cases.`);
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
