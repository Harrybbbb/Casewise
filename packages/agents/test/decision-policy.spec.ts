import { describe, expect, it } from "vitest";
import type { Finding, RecommendationOutput } from "@reviewer/contracts";
import { evaluatePolicy, type PolicyInput, transition } from "../src";

const rec = (over: Partial<RecommendationOutput> = {}): RecommendationOutput => ({
  verdict: "APPROVE",
  confidence: 0.93,
  summary: "Clean.",
  reasons: [{ text: "No findings.", findingIds: [] }],
  ruleFloor: "APPROVE",
  inputsMissing: [],
  ...over,
});
const finding = (severity: Finding["severity"]): Finding => ({
  id: `x:${severity}`,
  code: "RISK_CASH_INTENSIVE",
  severity,
  title: "t",
  detail: "d",
  evidence: [{ path: "p", observed: "o" }],
});
const base = (): PolicyInput => ({
  mode: "HUMAN_REVIEW_ON_EXCEPTION",
  steps: {
    "document-completeness": "COMPLETED",
    "identity-consistency": "COMPLETED",
    "risk-indicator": "COMPLETED",
    recommendation: "COMPLETED",
  },
  recommendation: rec(),
  findings: [],
  autonomyEnabled: true,
});

describe("decision policy v1", () => {
  it("auto-executes only when every check passes", () => {
    const r = evaluatePolicy(base());
    expect(r.outcome).toBe("AUTO_EXECUTE");
    expect(r.checks.every((c) => c.passed)).toBe(true);
    expect(r.policyVersion).toBe("policy-v1");
  });

  it.each<[string, (i: PolicyInput) => PolicyInput]>([
    ["mode", (i) => ({ ...i, mode: "HUMAN_APPROVAL_REQUIRED" })],
    ["kill_switch", (i) => ({ ...i, autonomyEnabled: false })],
    ["all_steps_ok", (i) => ({ ...i, steps: { ...i.steps, "risk-indicator": "FAILED" } })],
    ["all_steps_ok", (i) => ({ ...i, recommendation: rec({ degraded: true }) })],
    ["verdict_approve", (i) => ({ ...i, recommendation: rec({ verdict: "REFER" }) })],
    ["verdict_approve", (i) => ({ ...i, recommendation: rec({ verdict: "REJECT" }) })],
    ["confidence", (i) => ({ ...i, recommendation: rec({ confidence: 0.84 }) })],
    ["no_material_findings", (i) => ({ ...i, findings: [finding("MEDIUM")] })],
  ])("requires a human when %s fails", (checkId, mutate) => {
    const r = evaluatePolicy(mutate(base()));
    expect(r.outcome).toBe("HUMAN_REQUIRED");
    expect(r.checks.find((c) => c.id === checkId)?.passed).toBe(false);
  });

  it("ignores low and info findings", () => {
    expect(evaluatePolicy({ ...base(), findings: [finding("LOW"), finding("INFO")] }).outcome).toBe("AUTO_EXECUTE");
  });

  it("respects a configured confidence threshold", () => {
    expect(evaluatePolicy({ ...base(), minConfidence: 0.95 }).outcome).toBe("HUMAN_REQUIRED");
  });
});

describe("review state machine", () => {
  it("rejects illegal transitions", () => {
    expect(() => transition("AWAITING_HUMAN", "review.planned")).toThrow(/Illegal transition/);
    expect(() => transition("CLOSED", "decision.recorded")).toThrow();
    expect(() => transition("RUNNING", "action.executed")).toThrow();
  });
  it("only lets an unfinished review be superseded", () => {
    expect(transition("AWAITING_HUMAN", "review.superseded")).toBe("SUPERSEDED");
    expect(() => transition("CLOSED", "review.superseded")).toThrow();
    expect(() => transition("SUPERSEDED", "decision.recorded")).toThrow();
  });
  it("allows a human to close an awaiting review", () => {
    expect(transition(transition("AWAITING_HUMAN", "decision.recorded"), "review.closed")).toBe("CLOSED");
  });
});
