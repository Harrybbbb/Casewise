import { SEVERITY_RANK, type Severity } from "@reviewer/contracts";
import { tokenSetSimilarity } from "../util";
import type { LlmProvider, LlmRequest, LlmTask, LlmTasks } from "./provider";

type Handler<K extends LlmTask> = (input: LlmTasks[K]["input"]) => unknown;
export type MockOverrides = { [K in LlmTask]?: Handler<K> };

const ADVERSE_KEYWORDS = ["fraud", "investigation", "charged", "convicted", "laundering", "bribery", "sanction", "embezzle"];
const UNCLEAR_FUNDS_KEYWORDS = ["unknown", "various", "gift", "not disclosed", "undisclosed", "crypto", "winnings", "cash from"];

/**
 * Deterministic structured-output "model". Same input → same output, so the trace is reproducible.
 * Tests can override any task to simulate a model that misbehaves.
 */
export class MockLlmProvider implements LlmProvider {
  readonly name = "mock";
  constructor(private readonly overrides: MockOverrides = {}) {}

  async complete<K extends LlmTask>(req: LlmRequest<K>): Promise<unknown> {
    const override = this.overrides[req.task] as Handler<K> | undefined;
    if (override) return override(req.input);
    switch (req.task) {
      case "identity.name_compare":
        return this.nameCompare(req.input as LlmTasks["identity.name_compare"]["input"]);
      case "risk.free_text":
        return this.freeText(req.input as LlmTasks["risk.free_text"]["input"]);
      case "recommendation.explain":
        return this.explain(req.input as LlmTasks["recommendation.explain"]["input"]);
      default:
        throw new Error("unknown task");
    }
  }

  private nameCompare({ formName, documentName }: LlmTasks["identity.name_compare"]["input"]) {
    const sim = tokenSetSimilarity(formName, documentName);
    if (sim >= 0.85) return { result: "VARIANT", rationale: "Same name tokens with different punctuation or order." };
    return { result: "MISMATCH", rationale: `Name tokens overlap only ${(sim * 100).toFixed(0)}%.` };
  }

  private freeText({ field, text }: LlmTasks["risk.free_text"]["input"]) {
    const t = text.toLowerCase();
    if (field === "adverseMediaNote") {
      const hit = ADVERSE_KEYWORDS.find((k) => t.includes(k));
      return hit
        ? { relevant: true, severity: "MEDIUM", reason: `Note mentions "${hit}".` }
        : { relevant: false, severity: "INFO", reason: "Note does not describe financial-crime concerns." };
    }
    const hit = UNCLEAR_FUNDS_KEYWORDS.find((k) => t.includes(k));
    return hit
      ? { relevant: true, severity: "MEDIUM", reason: `Source of funds is vague ("${hit}").` }
      : { relevant: false, severity: "INFO", reason: "Source of funds is specific." };
  }

  private explain({ ruleFloor, findings, inputsMissing }: LlmTasks["recommendation.explain"]["input"]) {
    const ranked = [...findings].sort(
      (a, b) => SEVERITY_RANK[b.severity as Severity] - SEVERITY_RANK[a.severity as Severity],
    );
    const top = ranked[0];
    const topRank = top ? SEVERITY_RANK[top.severity as Severity] : -1;
    const verdict = ruleFloor;
    const confidence =
      topRank >= SEVERITY_RANK.CRITICAL ? 0.9 : topRank >= SEVERITY_RANK.HIGH ? 0.62 : topRank >= SEVERITY_RANK.MEDIUM ? 0.7 : topRank >= 0 ? 0.88 : 0.93;
    const material = ranked.filter((f) => SEVERITY_RANK[f.severity as Severity] >= SEVERITY_RANK.LOW).slice(0, 4);
    const reasons =
      material.length > 0
        ? material.map((f) => ({ text: `${f.title}: ${f.detail}`, findingIds: [f.id] }))
        : [{ text: "All three specialist checks completed with no findings of note.", findingIds: [] }];
    const summary =
      verdict === "APPROVE"
        ? "Documents are complete, identity is consistent and no risk indicators were raised."
        : verdict === "REJECT"
          ? `${top?.title ?? "A critical finding"} prevents onboarding. A person must confirm the rejection.`
          : `${material.map((f) => f.title.toLowerCase()).slice(0, 2).join(" and ") || "Missing agent input"} ${
              material.length > 1 ? "need" : "needs"
            } a manual review before a decision.${inputsMissing.length ? " Some checks did not complete." : ""}`;
    return { verdict, confidence, summary: summary.charAt(0).toUpperCase() + summary.slice(1), reasons };
  }
}
