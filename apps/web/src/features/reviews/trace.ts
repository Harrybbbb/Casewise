import {
  AGENT_META,
  type AgentId,
  type Finding,
  type PolicyCheck,
  type ReviewEventDto,
  SEVERITY_RANK,
  type StepStatus,
} from "@reviewer/contracts";
import type { Tone } from "./presentation";

export interface StepView {
  agentId: AgentId;
  status: StepStatus;
  attempts: number;
  durationMs: number | null;
  output: unknown;
  degraded: boolean;
  failedAttempts: { attempt: number; kind: string; message: string }[];
  error: { kind: string; message: string } | null;
  findings: Finding[];
}

export interface TraceView {
  planned: boolean;
  steps: Record<AgentId, StepView>;
  handoffHash: string | null;
  policy: { outcome: string; checks: PolicyCheck[]; durationMs?: number } | null;
  findings: Finding[];
  findingLabel: Record<string, string>; // id → "F1"
  lastEventAt: string | null;
}

/** The trace is rendered only from recorded events, so the analyst sees exactly what was recorded. */
export function buildTrace(events: ReviewEventDto[]): TraceView {
  const steps = Object.fromEntries(
    (Object.keys(AGENT_META) as AgentId[]).map((id) => [
      id,
      { agentId: id, status: "PENDING", attempts: 0, durationMs: null, output: null, degraded: false, failedAttempts: [], error: null, findings: [] } as StepView,
    ]),
  ) as Record<AgentId, StepView>;
  let planned = false;
  let handoffHash: string | null = null;
  let policy: TraceView["policy"] = null;

  for (const e of events) {
    const p = e.payload as Record<string, unknown>;
    const s = p.agentId ? steps[p.agentId as AgentId] : undefined;
    switch (e.type) {
      case "review.planned":
        planned = true;
        break;
      case "step.started":
        if (s) Object.assign(s, { status: "RUNNING", attempts: p.attempt as number });
        break;
      case "step.attempt_failed":
        s?.failedAttempts.push({ attempt: p.attempt as number, kind: p.kind as string, message: p.message as string });
        break;
      case "step.completed":
        if (s) {
          const output = p.output as { findings?: Finding[] } | null;
          Object.assign(s, {
            status: "COMPLETED",
            attempts: p.attempts,
            durationMs: p.durationMs,
            output,
            degraded: !!p.degraded,
            findings: output?.findings ?? [],
          });
        }
        break;
      case "step.failed":
        if (s) Object.assign(s, { status: "FAILED", attempts: p.attempts, error: { kind: p.kind as string, message: p.message as string } });
        break;
      case "handoff":
        handoffHash = p.payloadHash as string;
        break;
      case "policy.evaluated":
        policy = { outcome: p.outcome as string, checks: p.checks as PolicyCheck[], durationMs: p.durationMs as number | undefined };
        break;
      case "review.failed":
        for (const st of Object.values(steps)) if (st.status === "RUNNING" || st.status === "PENDING") st.status = "FAILED";
        break;
    }
  }

  const findings = (["document-completeness", "identity-consistency", "risk-indicator"] as AgentId[]).flatMap((id) => steps[id].findings);
  // synthetic AGENT_UNAVAILABLE findings for failed specialists (mirrors the supervisor's hand-off)
  for (const id of ["document-completeness", "identity-consistency", "risk-indicator"] as AgentId[]) {
    const st = steps[id];
    if (st.status === "FAILED" && st.error) {
      findings.push({
        id: `supervisor:AGENT_UNAVAILABLE:${id}`,
        code: "AGENT_UNAVAILABLE",
        severity: "HIGH",
        title: `${AGENT_META[id].name} did not complete`,
        detail: `Failed after ${st.attempts} ${st.attempts === 1 ? "attempt" : "attempts"} (${st.error.kind.toLowerCase()}).`,
        evidence: [{ path: `agents.${id}`, observed: `FAILED (${st.error.kind})`, expected: "COMPLETED" }],
      });
    }
  }
  const findingLabel = Object.fromEntries(findings.map((f, i) => [f.id, `F${i + 1}`]));
  return { planned, steps, handoffHash, policy, findings, findingLabel, lastEventAt: events.at(-1)?.createdAt ?? null };
}

/** Field path → tone of the most severe finding that cites it (for the case view highlight). */
export function flagsFromFindings(findings: Finding[]): Record<string, Tone> {
  const best: Record<string, number> = {};
  for (const f of findings) {
    for (const ev of f.evidence) {
      const path = ev.path.replace(/\.extracted\.\w+$/, "").replace(/\.(issuedOn|expiresOn|status)$/, "");
      for (const p of new Set([ev.path, path])) best[p] = Math.max(best[p] ?? -1, SEVERITY_RANK[f.severity]);
    }
  }
  return Object.fromEntries(
    Object.entries(best).map(([p, r]) => [p, r >= SEVERITY_RANK.HIGH ? "reject" : r >= SEVERITY_RANK.MEDIUM ? "refer" : "neutral"]),
  );
}

export function stepSummary(step: StepView): string {
  if (step.status === "PENDING") return "Waiting";
  if (step.status === "RUNNING") return step.attempts > 1 ? `Retrying (attempt ${step.attempts})` : "Running";
  if (step.status === "FAILED") {
    return `Failed after ${step.attempts} ${step.attempts === 1 ? "attempt" : "attempts"} · ${step.error?.kind.toLowerCase() ?? "error"}`;
  }
  const out = step.output as Record<string, unknown> | null;
  if (step.agentId === "recommendation" && out) {
    const v = out.verdict as string;
    return `${v.charAt(0) + v.slice(1).toLowerCase()} · ${(out.confidence as number).toFixed(2)}${step.degraded ? " · templated fallback" : ""}`;
  }
  if (step.findings.length === 0) {
    return step.agentId === "document-completeness" ? "All required present" : step.agentId === "identity-consistency" ? "Identity consistent" : "No risk indicators";
  }
  const top = [...step.findings].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  const sev = top[0]!.severity;
  const n = top.filter((f) => f.severity === sev).length;
  if (step.findings.length === 1) return `${top[0]!.title} (${sev.toLowerCase()})`;
  return `${n} ${sev.toLowerCase()} ${n === 1 ? "finding" : "findings"}${step.findings.length > n ? ` · ${step.findings.length - n} more` : ""}`;
}
