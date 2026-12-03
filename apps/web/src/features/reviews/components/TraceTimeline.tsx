"use client";
import { Gavel } from "lucide-react";
import type { ReviewStatus } from "@reviewer/contracts";
import { StatusDot } from "@/components/feedback/StatusBadge";
import { MonoId } from "@/components/data-display/MonoId";
import { formatDuration } from "@/lib/formatting/time";
import type { TraceView } from "../trace";
import { AgentStepRow } from "./AgentStepRow";

function StageLabel({ children }: { children: React.ReactNode }) {
  return <div className="px-2 pt-5 pb-1.5 text-[11px] font-medium tracking-[0.04em] text-muted-foreground uppercase first:pt-1">{children}</div>;
}

export function TraceTimeline({ trace, status, onEvidence }: { trace: TraceView; status: ReviewStatus; onEvidence: (p: string) => void }) {
  const policy = trace.policy;
  const policyTone = !policy ? (status === "FAILED" ? "reject" : "neutral") : policy.outcome === "AUTO_EXECUTE" ? "approve" : "refer";
  return (
    <div aria-live="polite" aria-label="Execution trace" className="relative rounded-lg border bg-card p-3">
      <StageLabel>Stage 1 · parallel</StageLabel>
      {(["document-completeness", "identity-consistency", "risk-indicator"] as const).map((id) => (
        <AgentStepRow
          key={id}
          step={trace.steps[id]}
          labels={trace.findingLabel}
          onEvidence={onEvidence}
          synthetic={trace.findings.filter((f) => f.id === `supervisor:AGENT_UNAVAILABLE:${id}`)}
        />
      ))}
      <StageLabel>
        Stage 2 · hand-off
        {trace.handoffHash && (
          <span className="ml-2 tracking-normal normal-case">
            fingerprint <MonoId value={trace.handoffHash} />
          </span>
        )}
      </StageLabel>
      <AgentStepRow step={trace.steps.recommendation} labels={trace.findingLabel} onEvidence={onEvidence} />
      <StageLabel>Stage 3 · rules</StageLabel>
      <div className="grid min-h-11 grid-cols-[12px_16px_minmax(110px,170px)_minmax(80px,1fr)_auto_52px_16px] items-center gap-3 px-2 text-[13px]">
        <StatusDot tone={policyTone} className="size-2 ring-4 ring-card" />
        <Gavel className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden />
        <span className="font-medium">Decision policy</span>
        <span key={policy?.outcome ?? status} className="animate-fade-in truncate text-muted-foreground">
          {policy ? (policy.outcome === "AUTO_EXECUTE" ? "Auto-execute approval" : "Human required") : status === "FAILED" ? "Not evaluated" : "Waiting"}
        </span>
        <span />
        <span className="text-right font-mono text-xs tabular text-muted-foreground">{policy ? formatDuration(policy.durationMs ?? 0) : ""}</span>
        <span />
      </div>
    </div>
  );
}
