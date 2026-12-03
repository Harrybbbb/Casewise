import "reflect-metadata";
import path from "node:path";
import { config } from "dotenv";
config({ path: path.resolve(__dirname, "../../../.env") });

import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { configureApp } from "./bootstrap";
import { loadEnv } from "./config/env.schema";

async function main() {
  const env = loadEnv(); // fails fast: invalid config, or fault injection in production
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: true });
  app.useBodyParser("json", { limit: "256kb" });
  configureApp(app);
  await app.listen(env.API_PORT);
  Logger.log(`API listening on :${env.API_PORT} (fakeLlm=${env.USE_FAKE_LLM}, faultInjection=${env.ALLOW_FAULT_INJECTION})`, "Bootstrap");
}
main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
