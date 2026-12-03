"use client";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { AGENT_META } from "@reviewer/contracts";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { JsonViewer } from "@/components/data-display/JsonViewer";
import { StatusDot } from "@/components/feedback/StatusBadge";
import { formatDuration } from "@/lib/formatting/time";
import { cn } from "@/lib/utils";
import { AGENT_ICON, STEP_STATUS, TONE_CLASSES } from "../presentation";
import { type StepView, stepSummary } from "../trace";
import { FindingList } from "./FindingList";

const KIND_TEXT: Record<string, string> = { TIMEOUT: "timed out", EXCEPTION: "raised an exception", INVALID_OUTPUT: "returned invalid output" };

export function AgentStepRow({ step, labels, onEvidence, defaultOpen, synthetic = [] }: {
  step: StepView;
  synthetic?: import("@reviewer/contracts").Finding[];
  labels: Record<string, string>;
  onEvidence?: (path: string) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(!!defaultOpen);
  const meta = AGENT_META[step.agentId];
  const Icon = AGENT_ICON[step.agentId];
  const st = STEP_STATUS[step.status];
  const expandable = step.status === "COMPLETED" || step.status === "FAILED";
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger
        disabled={!expandable}
        className="group grid min-h-11 w-full grid-cols-[12px_16px_minmax(110px,170px)_minmax(80px,1fr)_auto_52px_16px] items-center gap-3 rounded-md px-2 text-left text-[13px] transition-colors duration-[120ms] hover:bg-accent/70 data-[state=open]:bg-accent/50 disabled:hover:bg-transparent"
        aria-label={`${meta.name}: ${st.label}. ${stepSummary(step)}`}
      >
        <StatusDot tone={st.tone} pulse={st.pulse} className="size-2 ring-4 ring-card" />
        <Icon className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden />
        <span className="truncate font-medium">{meta.name}</span>
        {step.status === "PENDING" || step.status === "RUNNING" ? (
          <span className="flex items-center gap-2 text-muted-foreground">
            {step.status === "RUNNING" && step.attempts > 1 ? <span>{stepSummary(step)}</span> : <Skeleton className="h-3 w-40" />}
          </span>
        ) : (
          <span key={step.status} className={cn("animate-fade-in truncate", step.status === "FAILED" ? TONE_CLASSES.reject.text : "text-muted-foreground")}>{stepSummary(step)}</span>
        )}
        <span className={cn("text-xs whitespace-nowrap", step.attempts > 1 ? TONE_CLASSES.refer.text : "text-transparent")}>
          {step.attempts > 1 ? `${step.attempts} attempts` : "·"}
        </span>
        <span className="text-right font-mono text-xs tabular text-muted-foreground">{formatDuration(step.durationMs)}</span>
        {expandable ? (
          <ChevronRight className={cn("size-4 text-muted-foreground transition-transform duration-[180ms] ease-[cubic-bezier(0.2,0,0,1)]", open && "rotate-90")} aria-hidden />
        ) : (
          <span />
        )}
      </CollapsibleTrigger>
      <CollapsibleContent className="ml-[17px] overflow-hidden border-l border-dashed pl-6 data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
        <div className="pb-3"><p className="pt-1 pb-3 text-xs text-muted-foreground">Goal: {meta.goal}</p>
        {step.failedAttempts.length > 0 && (
          <ul className="mb-3 flex flex-col gap-0.5 text-xs">
            {step.failedAttempts.map((a) => (
              <li key={a.attempt} className={TONE_CLASSES.refer.text}>
                Attempt {a.attempt} · {KIND_TEXT[a.kind] ?? a.kind.toLowerCase()} <span className="text-muted-foreground">({a.message})</span>
              </li>
            ))}
          </ul>
        )}
        {step.status === "FAILED" && (
          <>
            <p className="mb-3 text-[13px]">No output. The supervisor added this finding to the hand-off:</p>
            <div className="mb-3"><FindingList findings={synthetic} labels={labels} onEvidence={onEvidence} /></div>
          </>
        )}
        {step.agentId !== "recommendation" && step.status === "COMPLETED" && (
          <div className="mb-3"><FindingList findings={step.findings} labels={labels} onEvidence={onEvidence} /></div>
        )}
        {step.output != null && (
          <Collapsible>
            <CollapsibleTrigger className="group flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <ChevronRight className="size-3.5 transition-transform group-data-[state=open]:rotate-90" aria-hidden /> Raw output
            </CollapsibleTrigger>
            <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down"><div className="pt-2 pb-3"><JsonViewer value={step.output} label="raw output" /></div></CollapsibleContent>
          </Collapsible>
        )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
