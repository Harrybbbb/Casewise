import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { OnboardingCase } from "@reviewer/contracts";

export const SAMPLE_DESCRIPTIONS: Record<string, string> = {
  "CASE-1001": "Clean individual. Approves, and is auto-executed in exception mode.",
  "CASE-1002": "Proof of address is 140 days old (medium finding).",
  "CASE-1003": "Date of birth on the passport differs from the form (high finding).",
  "CASE-1004": "Self-declared PEP living in a synthetic high-risk jurisdiction.",
  "CASE-1005": "Business whose director matches the synthetic sanctions list.",
  "CASE-1006": "Identity agent times out on every attempt. Review continues degraded.",
  "CASE-1007": "Risk agent fails once, then recovers on retry.",
  "CASE-1008": "Recommendation agent returns invalid output. Templated fallback is used.",
};

export const SAMPLE_CASES_DIR = path.resolve(__dirname, "../seed/cases");

/** Load and validate every sample case. Throws if any file fails the schema. */
export function loadSampleCases(dir = SAMPLE_CASES_DIR): OnboardingCase[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const parsed = OnboardingCase.safeParse(JSON.parse(readFileSync(path.join(dir, f), "utf8")));
      if (!parsed.success) throw new Error(`Seed file ${f} is invalid: ${parsed.error.message}`);
      return parsed.data;
    });
}
