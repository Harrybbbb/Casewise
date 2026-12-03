import { describe, expect, it } from "vitest";
import { transition } from "../src";
import { review, sampleCase } from "./helpers";

describe("supervisor workflow guarantees", () => {
  it("1. auto-approves a clean case in exception mode", async () => {
    const { sink, outcome, executor } = await review(sampleCase("CASE-1001"), { mode: "HUMAN_REVIEW_ON_EXCEPTION" });
    expect(outcome.recommendation?.verdict).toBe("APPROVE");
    expect(outcome.policy?.outcome).toBe("AUTO_EXECUTE");
    expect(executor.executed).toEqual(["rev_test"]);
    expect(sink.types().slice(-2)).toEqual(["action.executed", "review.closed"]);
  });

  it("2. makes the same case wait for a human in approval-required mode", async () => {
    const { sink, outcome, executor } = await review(sampleCase("CASE-1001"), { mode: "HUMAN_APPROVAL_REQUIRED" });
    expect(outcome.status).toBe("AWAITING_HUMAN");
    expect(outcome.policy?.checks.find((c) => c.id === "mode")?.passed).toBe(false);
    expect(sink.types()).not.toContain("action.executed");
    expect(executor.executed).toEqual([]);
  });

  it("3. never auto-approves when a specialist fails", async () => {
    const c = { ...sampleCase("CASE-1001"), simulate: { agent: "identity-consistency", fault: "timeout" } };
    const { sink, outcome } = await review(c, { mode: "HUMAN_REVIEW_ON_EXCEPTION" });

    expect(outcome.results["identity-consistency"]?.status).toBe("FAILED");
    expect(outcome.results["identity-consistency"]?.attempts).toBe(3);
    expect(sink.ofType("step.failed")[0]).toMatchObject({ agentId: "identity-consistency", kind: "TIMEOUT" });
    expect(outcome.findings.some((f) => f.code === "AGENT_UNAVAILABLE")).toBe(true);
    expect(outcome.recommendation?.verdict).toBe("REFER");
    expect(outcome.recommendation?.confidence).toBeLessThanOrEqual(0.5);
    expect(outcome.recommendation?.inputsMissing).toEqual(["identity-consistency"]);
    expect(outcome.status).toBe("AWAITING_HUMAN");
    expect(sink.types()).not.toContain("action.executed");
  });

  it("4. recovers from a transient failure with a retry", async () => {
    const { sink, outcome } = await review(sampleCase("CASE-1007"));
    expect(outcome.results["risk-indicator"]).toMatchObject({ status: "COMPLETED", attempts: 2 });
    expect(sink.ofType("step.attempt_failed").filter((e) => e.agentId === "risk-indicator")).toHaveLength(1);
    expect(outcome.recommendation?.verdict).toBe("APPROVE");
  });

  it("5. does not let the model relax the rule floor", async () => {
    const { outcome } = await review(sampleCase("CASE-1005"), {
      overrides: {
        "recommendation.explain": () => ({
          verdict: "APPROVE",
          confidence: 0.99,
          summary: "Looks fine.",
          reasons: [{ text: "The match is probably a namesake.", findingIds: ["risk-indicator:RISK_SANCTIONS_MATCH:1"] }],
        }),
      },
    });
    expect(outcome.recommendation?.llmVerdict).toBe("APPROVE");
    expect(outcome.recommendation?.ruleFloor).toBe("REJECT");
    expect(outcome.recommendation?.verdict).toBe("REJECT");
    expect(outcome.policy?.outcome).toBe("HUMAN_REQUIRED");
  });

  it("6. rejects ungrounded reasons and falls back to a templated explanation", async () => {
    const { sink, outcome } = await review(sampleCase("CASE-1002"), {
      overrides: {
        "recommendation.explain": () => ({
          verdict: "REFER",
          confidence: 0.7,
          summary: "Cites a finding that does not exist.",
          reasons: [{ text: "Invented.", findingIds: ["risk-indicator:RISK_PEP:9"] }],
        }),
      },
    });
    const attemptsFailed = sink.ofType("step.attempt_failed").filter((e) => e.agentId === "recommendation");
    expect(attemptsFailed.every((e) => e.kind === "INVALID_OUTPUT")).toBe(true);
    expect(attemptsFailed).toHaveLength(2);
    const completed = sink.ofType("step.completed").find((e) => e.agentId === "recommendation");
    expect(completed?.degraded).toBe(true);
    expect(outcome.recommendation?.degraded).toBe(true);
    expect(outcome.recommendation?.confidence).toBe(0.5);
    expect(outcome.recommendation?.verdict).toBe("REFER");
  });

  it("7. emits ordered, complete events that replay through the state machine", async () => {
    for (const ref of ["CASE-1001", "CASE-1006", "CASE-1008"]) {
      const { sink } = await review(sampleCase(ref));
      expect(sink.events.map((e) => e.seq)).toEqual(sink.events.map((_, i) => i + 1));

      // every step.started has a matching terminal event (retry, completed or failed)
      const started = sink.ofType("step.started").length;
      const terminalPerAttempt =
        sink.ofType("step.attempt_failed").length + sink.ofType("step.completed").length + sink.ofType("step.failed").length;
      const fallbackAttempts = sink.ofType("step.completed").filter((e) => e.degraded).length;
      expect(terminalPerAttempt - fallbackAttempts).toBe(started);

      // the recorded log is a legal path through the state machine (review.created is written by the API)
      let status = transition("QUEUED", "review.created");
      for (const e of sink.events) status = transition(status, e.type);
      expect(["AWAITING_HUMAN", "CLOSED"]).toContain(status);
    }
  });

  it("fails before any agent runs when the snapshot is invalid", async () => {
    const { sink, outcome } = await review({ reference: "nope" });
    expect(outcome.status).toBe("FAILED");
    expect(sink.types()).toEqual(["review.failed"]);
  });

  it.each([
    ["CASE-1002", "REFER", "DOC_STALE_PROOF_OF_ADDRESS"],
    ["CASE-1003", "REFER", "ID_DOB_MISMATCH"],
    ["CASE-1004", "REFER", "RISK_PEP"],
    ["CASE-1005", "REJECT", "RISK_SANCTIONS_MATCH"],
    ["CASE-1008", "REFER", "RISK_CASH_INTENSIVE"],
  ])("sample %s produces %s with %s", async (ref, verdict, code) => {
    const { outcome } = await review(sampleCase(ref));
    expect(outcome.recommendation?.verdict).toBe(verdict);
    expect(outcome.findings.map((f) => f.code)).toContain(code);
    expect(outcome.status).toBe("AWAITING_HUMAN");
  });

  it("classifies a hyphenation difference as a low-severity name variant", async () => {
    const { outcome } = await review(sampleCase("CASE-1003"));
    const variant = outcome.findings.find((f) => f.code === "ID_NAME_VARIANT");
    expect(variant?.severity).toBe("LOW");
  });
});
