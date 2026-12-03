import path from "node:path";
import { config } from "dotenv";

/** Integration tests never touch the dev database: they use <db>_test on the same server. */
export function testDatabaseUrl(): string {
  config({ path: path.resolve(__dirname, "../../../.env"), quiet: true });
  const url = new URL(process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/case_reviewer");
  const name = url.pathname.replace(/^\//, "");
  url.pathname = `/${name.endsWith("_test") ? name : `${name}_test`}`;
  return url.toString();
}
