"use client";
import { useState } from "react";
import {
  ArrowRight,
  Ban,
  ChevronRight,
  CircleCheck,
  CircleX,
  CopyMinus,
  FilePlus2,
  Gavel,
  type LucideIcon,
  Play,
  RotateCw,
  Scale,
  Send,
  ShieldCheck,
  UserRound,
  Workflow,
} from "lucide-react";
import { AGENT_META, type AgentId, type PolicyCheck, type ReviewEventDto } from "@reviewer/contracts";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { JsonViewer } from "@/components/data-display/JsonViewer";
import { MonoId } from "@/components/data-display/MonoId";
import { ACTION_LABEL, actorLabel, MODE_LABEL } from "@/lib/formatting/labels";
import { formatDateTime, formatDuration, formatTime } from "@/lib/formatting/time";
import { cn } from "@/lib/utils";
import { AGENT_ICON, DECISION_TONE, type Tone, TONE_CLASSES } from "../presentation";
import { AgentOutputView, RecommendationView } from "./AgentOutputView";
import { PolicyChecklist } from "./PolicyChecklist";

type P = Record<string, unknown>;
const cap = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
const agentName = (id: unknown) => AGENT_META[id as AgentId]?.name ?? String(id);
const KIND: Record<string, string> = { TIMEOUT: "timed out", EXCEPTION: "raised an error", INVALID_OUTPUT: "gave an invalid answer" };

export function actorName(actor: string): string {
  if (actor === "supervisor") return "Supervisor";
  if (actor.startsWith("agent:")) return `${agentName(actor.slice(6))} agent`;
  if (actor.startsWith("policy:")) return `Decision policy ${actor.slice(7)}`;
  if (actor.startsWith("system:")) return "System";
  return actorLabel(actor);
}

/** Title, one-line summary, icon and tone for any event. Used by the timeline and the audit log. */
export function describeEvent(e: { type: string; payload: P }): { title: string; summary: string; icon: LucideIcon; tone: Tone } {
  const p = e.payload;
  switch (e.type) {
    case "review.created":
      return { title: "Review created", summary: `${MODE_LABEL[p.autonomyMode as keyof typeof MODE_LABEL] ?? p.autonomyMode} · ${p.policyVersion}`, icon: FilePlus2, tone: "neutral" };
    case "review.planned":
      return { title: "Plan set", summary: "Three checks in parallel, then a recommendation, then the decision policy", icon: Workflow, tone: "neutral" };
    case "step.started":
      return { title: `${agentName(p.agentId)} started`, summary: Number(p.attempt) > 1 ? `Attempt ${p.attempt}` : "First attempt", icon: Play, tone: "info" };
    case "step.attempt_failed":
      return {
        title: `${agentName(p.agentId)}: attempt ${p.attempt} failed`,
        summary: `It ${KIND[String(p.kind)] ?? "failed"}${Number(p.retryInMs) > 0 ? `; retrying in ${formatDuration(Number(p.retryInMs))}` : ""}`,
        icon: RotateCw,
        tone: "refer",
      };
    case "step.completed": {
      const out = (p.output ?? {}) as { findings?: unknown[]; verdict?: string; confidence?: number };
      const summary =
        p.agentId === "recommendation"
          ? `${cap(String(out.verdict ?? ""))} at ${Number(out.confidence ?? 0).toFixed(2)} confidence${p.degraded ? " · templated fallback" : ""}`
          : `${out.findings?.length ? `${out.findings.length} ${out.findings.length === 1 ? "finding" : "findings"}` : "Nothing found"} · ${formatDuration(Number(p.durationMs))}`;
      return { title: `${agentName(p.agentId)} finished`, summary, icon: AGENT_ICON[p.agentId as AgentId] ?? CircleCheck, tone: p.degraded ? "refer" : "approve" };
    }
    case "step.failed":
      return { title: `${agentName(p.agentId)} failed`, summary: `Gave up after ${p.attempts} ${p.attempts === 1 ? "attempt" : "attempts"}: it ${KIND[String(p.kind)] ?? "failed"}`, icon: CircleX, tone: "reject" };
    case "handoff":
      return { title: "Findings handed to the recommendation agent", summary: "The three checks finished; their results were sealed with a fingerprint", icon: Send, tone: "neutral" };
    case "recommendation.produced":
      return { title: "Recommendation made", summary: `${cap(String(p.verdict))} · confidence ${Number(p.confidence).toFixed(2)}`, icon: Scale, tone: p.verdict === "APPROVE" ? "approve" : p.verdict === "REJECT" ? "reject" : "refer" };
    case "policy.evaluated": {
      const failed = ((p.checks as PolicyCheck[]) ?? []).filter((c) => !c.passed).length;
      return {
        title: "Decision policy checked",
        summary: p.outcome === "AUTO_EXECUTE" ? "All checks passed: approval can be automated" : `${failed} ${failed === 1 ? "check" : "checks"} did not pass: a person must decide`,
        icon: Gavel,
        tone: p.outcome === "AUTO_EXECUTE" ? "approve" : "refer",
      };
    }
    case "action.executed":
      return { title: "Approved automatically", summary: `Executed by ${actorName(String(p.actor))}`, icon: ShieldCheck, tone: "approve" };
    case "review.awaiting_human":
      return { title: "Sent to a person for a decision", summary: `${(p.reasons as string[])?.length ?? 0} reasons`, icon: UserRound, tone: "refer" };
    case "decision.recorded":
      return {
        title: `Decision: ${ACTION_LABEL[p.action as keyof typeof ACTION_LABEL] ?? p.action}`,
        summary: `By ${actorLabel(String(p.actor))}${p.agreesWithRecommendation ? "" : " · overrode the recommendation"}`,
        icon: UserRound,
        tone: DECISION_TONE[String(p.action)] ?? "neutral",
      };
    case "review.closed":
      return { title: "Review closed", summary: `Final action: ${(ACTION_LABEL[p.finalAction as keyof typeof ACTION_LABEL] ?? String(p.finalAction)).toLowerCase()}`, icon: CircleCheck, tone: "neutral" };
    case "review.failed":
      return { title: "Review failed", summary: String(p.reason), icon: Ban, tone: "reject" };
    case "review.superseded":
      return { title: "Review superseded", summary: "Replaced by a newer review of the same case", icon: CopyMinus, tone: "neutral" };
    default:
      return { title: e.type, summary: "", icon: Workflow, tone: "neutral" };
  }
}

const STAGE_MODE: Record<string, string> = { parallel: "in parallel", handoff: "hand-off", rules: "rules" };

/** The readable body of one event. */
export function EventDetails({ event, labels = {} }: { event: { type: string; payload: P }; labels?: Record<string, string> }) {
  const p = event.payload;
  switch (event.type) {
    case "review.created":
      return (
        <KV rows={[
          ["Mode", MODE_LABEL[p.autonomyMode as keyof typeof MODE_LABEL] ?? String(p.autonomyMode)],
          ["Policy version", String(p.policyVersion)],
          ["Case fingerprint", <MonoId key="h" value={String(p.caseSnapshotHash)} />],
        ]} />
      );
    case "review.planned":
      return (
        <ol className="flex flex-wrap items-stretch gap-2 text-[13px]">
          {(p.stages as { stage: number; mode: string; steps: string[] }[]).map((s, i, all) => (
            <li key={s.stage} className="flex items-center gap-2">
              <div className="rounded-md border bg-background px-3 py-2">
                <div className="mb-1 text-[11px] font-medium tracking-[0.04em] text-muted-foreground uppercase">
                  Stage {s.stage} · {STAGE_MODE[s.mode] ?? s.mode}
                </div>
                <ul className="flex flex-col gap-0.5">
                  {s.steps.map((st) => {
                    const Icon = AGENT_ICON[st as AgentId] ?? Gavel;
                    return (
                      <li key={st} className="flex items-center gap-1.5">
                        <Icon className="size-3.5 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                        {st === "decision-policy" ? "Decision policy" : agentName(st)}
                      </li>
                    );
                  })}
                </ul>
              </div>
              {i < all.length - 1 && <ArrowRight className="size-4 text-muted-foreground" aria-hidden />}
            </li>
          ))}
        </ol>
      );
    case "step.started":
      return <KV rows={[["Agent", agentName(p.agentId)], ["Attempt", String(p.attempt)], ["Goal", AGENT_META[p.agentId as AgentId]?.goal ?? ""]]} />;
    case "step.attempt_failed":
      return (
        <KV rows={[
          ["Agent", agentName(p.agentId)],
          ["What happened", `Attempt ${p.attempt} ${KIND[String(p.kind)] ?? "failed"}`],
          ["Detail", String(p.message)],
          ["Next", Number(p.retryInMs) > 0 ? `Retry after ${formatDuration(Number(p.retryInMs))}` : "No retries left; using the fallback"],
        ]} />
      );
    case "step.completed":
      return (
        <div className="flex flex-col gap-3">
          <KV rows={[["Took", `${formatDuration(Number(p.durationMs))} over ${p.attempts} ${p.attempts === 1 ? "attempt" : "attempts"}`]]} />
          <AgentOutputView agentId={p.agentId as AgentId} output={p.output} labels={labels} />
        </div>
      );
    case "step.failed":
      return (
        <KV rows={[
          ["Agent", agentName(p.agentId)],
          ["Attempts", String(p.attempts)],
          ["Reason", `It ${KIND[String(p.kind)] ?? "failed"} (${p.message})`],
          ["Effect", "The review continued without it, so it cannot be approved automatically"],
        ]} />
      );
    case "handoff":
      return (
        <KV rows={[
          ["From", (p.from as string[]).map(agentName).join(", ")],
          ["To", agentName(p.to)],
          ["Fingerprint", <MonoId key="h" value={String(p.payloadHash)} />],
        ]} />
      );
    case "recommendation.produced":
      return <RecommendationView rec={p as never} labels={labels} />;
    case "policy.evaluated":
      return <PolicyChecklist outcome={String(p.outcome)} checks={p.checks as PolicyCheck[]} version={String(p.policyVersion)} />;
    case "action.executed":
      return <KV rows={[["Action", ACTION_LABEL[p.action as keyof typeof ACTION_LABEL] ?? String(p.action)], ["Executed by", actorName(String(p.actor))]]} />;
    case "review.awaiting_human":
      return (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-[13px]">
          {(p.reasons as string[]).map((r) => <li key={r}>{r}</li>)}
        </ul>
      );
    case "decision.recorded":
      return (
        <KV rows={[
          ["Decision", ACTION_LABEL[p.action as keyof typeof ACTION_LABEL] ?? String(p.action)],
          ["By", actorLabel(String(p.actor))],
          ["Rationale", String(p.rationale)],
          ["Matches the recommendation", p.agreesWithRecommendation ? "Yes" : "No, this was an override"],
        ]} />
      );
    case "review.closed":
      return <KV rows={[["Final action", ACTION_LABEL[p.finalAction as keyof typeof ACTION_LABEL] ?? String(p.finalAction)]]} />;
    case "review.failed":
      return <KV rows={[["Reason", String(p.reason)]]} />;
    case "review.superseded":
      return <KV rows={[["Reason", String(p.reason)], ["Replaced by review", <MonoId key="b" value={String(p.by)} />]]} />;
    default:
      return null;
  }
}

function KV({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(120px,180px)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="min-w-0 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Collapsed by default: the exact recorded data, for audits and support. */
export function TechnicalDetails({ value }: { value: unknown }) {
  return (
    <Collapsible>
      <CollapsibleTrigger className="group mt-3 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ChevronRight className="size-3.5 transition-transform duration-[180ms] group-data-[state=open]:rotate-90" aria-hidden />
        Technical details
      </CollapsibleTrigger>
      <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
        <div className="pt-2"><JsonViewer value={value} label="recorded data" /></div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Readable, append-only history of a review. */
export function EventTimeline({ events, labels }: { events: ReviewEventDto[]; labels: Record<string, string> }) {
  const [open, setOpen] = useState<Set<number>>(new Set());
  const toggle = (seq: number) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(seq)) n.delete(seq);
      else n.add(seq);
      return n;
    });
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>Everything that happened, in order. This history cannot be edited.</span>
        <button
          type="button"
          className="hover:text-foreground"
          onClick={() => setOpen(open.size ? new Set() : new Set(events.map((e) => e.seq)))}
        >
          {open.size ? "Collapse all" : "Expand all"}
        </button>
      </div>
      <ol className="stagger relative">
        <span aria-hidden className="absolute top-3 bottom-3 left-[15px] w-px bg-border" />
        {events.map((e, i) => {
          const d = describeEvent(e);
          const Icon = d.icon;
          const isOpen = open.has(e.seq);
          return (
            <li key={e.seq} style={{ ["--i" as string]: Math.min(i, 20) }} className="relative">
              <Collapsible open={isOpen} onOpenChange={() => toggle(e.seq)}>
                <CollapsibleTrigger className="group grid w-full grid-cols-[32px_minmax(0,1fr)_auto_16px] items-center gap-3 rounded-md py-2 pr-2 text-left transition-colors duration-[120ms] hover:bg-accent/60">
                  <span className={cn("relative z-10 grid size-8 place-items-center rounded-full border bg-card", TONE_CLASSES[d.tone].border)}>
                    <Icon className={cn("size-3.5", d.tone === "neutral" ? "text-muted-foreground" : TONE_CLASSES[d.tone].text)} strokeWidth={2} aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium">{d.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {d.summary} · {actorName(e.actor)}
                    </span>
                  </span>
                  <time dateTime={e.createdAt} title={formatDateTime(e.createdAt)} className="font-mono text-xs tabular text-muted-foreground">
                    {formatTime(e.createdAt)}
                  </time>
                  <ChevronRight className={cn("size-4 text-muted-foreground transition-transform duration-[180ms]", isOpen && "rotate-90")} aria-hidden />
                </CollapsibleTrigger>
                <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
                  <div className="mb-2 ml-11 rounded-md border bg-background p-3">
                    <EventDetails event={e} labels={labels} />
                    <TechnicalDetails value={e.payload} />
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
