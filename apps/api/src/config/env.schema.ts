import { z } from "zod";
import { AutonomyMode } from "@reviewer/contracts";
import { LLM_PROVIDERS } from "@reviewer/agents";

const bool = z
  .string()
  .optional()
  .transform((v) => v === "true");

/** Validated at boot. Error messages name variables, never their values. */
export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().default(4000),
    DATABASE_URL: z.string().min(1),
    LLM_PROVIDER: z.enum(LLM_PROVIDERS).default("langchain-fake"),
    OPENAI_API_KEY: z.string().optional(),
    OPENAI_MODEL: z.string().default("gpt-4.1-mini"),
    REVIEW_DEADLINE_MS: z.coerce.number().int().positive().default(30_000),
    DEFAULT_AUTONOMY_MODE: AutonomyMode.default("HUMAN_APPROVAL_REQUIRED"),
    AUTONOMY_ENABLED: bool,
    AUTO_APPROVE_MIN_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.85),
    ALLOW_FAULT_INJECTION: bool,
    MOCK_LATENCY: z.string().optional().transform((v) => v !== "false"),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && env.ALLOW_FAULT_INJECTION) {
      ctx.addIssue({ code: "custom", path: ["ALLOW_FAULT_INJECTION"], message: "must not be true in production" });
    }
    if ((env.LLM_PROVIDER === "openai" || env.LLM_PROVIDER === "langchain-openai") && !env.OPENAI_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["OPENAI_API_KEY"], message: `is required when LLM_PROVIDER=${env.LLM_PROVIDER}` });
    }
  });
export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // .env.example has inline comments after values; strip them defensively
  const cleaned = Object.fromEntries(
    Object.entries(source).map(([k, v]) => [k, typeof v === "string" ? v.replace(/\s+#.*$/, "").trim() : v]),
  );
  const parsed = EnvSchema.safeParse(cleaned);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${names}`);
  }
  return parsed.data;
}
