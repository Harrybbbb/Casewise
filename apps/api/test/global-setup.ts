import { execSync } from "node:child_process";
import path from "node:path";
import { Client } from "pg";
import { testDatabaseUrl } from "./test-db";

/** Create the test database if needed, apply migrations, and start every run empty. */
export default async function setup() {
  const url = new URL(testDatabaseUrl());
  const dbName = url.pathname.slice(1);
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
  if (exists.rowCount === 0) await client.query(`CREATE DATABASE "${dbName.replace(/"/g, "")}"`);
  await client.end();

  execSync("pnpm exec prisma migrate deploy", {
    cwd: path.resolve(__dirname, "../../../packages/db"),
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: "pipe",
  });

  const db = new Client({ connectionString: url.toString() });
  await db.connect();
  await db.query("TRUNCATE decisions, recommendations, agent_steps, review_events, reviews, cases CASCADE");
  await db.end();
}
