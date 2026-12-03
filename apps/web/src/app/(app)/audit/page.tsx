"use client";
import Link from "next/link";
import { Fragment, useState } from "react";
import { JsonViewer } from "@/components/data-display/JsonViewer";
import { MonoId } from "@/components/data-display/MonoId";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { PageHeader } from "@/components/layout/PageHeader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { type AuditItem, useAudit } from "@/features/reviews/api/queries";
import { formatDateTime, formatTime } from "@/lib/formatting/time";
import { actorLabel } from "@/lib/formatting/labels";

const TYPES = [
  "review.created", "review.planned", "step.started", "step.attempt_failed", "step.completed", "step.failed", "handoff",
  "recommendation.produced", "policy.evaluated", "action.executed", "review.awaiting_human", "decision.recorded", "review.closed", "review.failed", "review.superseded",
];
const ACTORS = ["supervisor", "agent:", "policy:", "user:"];

function summary(e: AuditItem): string {
  const p = e.payload as Record<string, unknown>;
  switch (e.type) {
    case "step.started": return `${p.agentId} attempt ${p.attempt}`;
    case "step.attempt_failed": return `${p.agentId} attempt ${p.attempt} ${String(p.kind).toLowerCase()}, retry in ${p.retryInMs}ms`;
    case "step.completed": return `${p.agentId} in ${p.durationMs}ms${p.degraded ? " (degraded)" : ""}`;
    case "step.failed": return `${p.agentId} after ${p.attempts} attempts (${String(p.kind).toLowerCase()})`;
    case "recommendation.produced": return `${p.verdict} at ${Number(p.confidence).toFixed(2)}, floor ${p.ruleFloor}`;
    case "policy.evaluated": return String(p.outcome);
    case "action.executed": return `${p.action} by ${p.actor}`;
    case "decision.recorded": return `${p.action} by ${actorLabel(String(p.actor))}${p.agreesWithRecommendation ? "" : " (override)"}`;
    case "review.closed": return `Final action ${p.finalAction}`;
    case "review.failed": return String(p.reason);
    case "review.superseded": return "Replaced by a newer review of the same case";
    case "review.created": return `${p.autonomyMode}, ${p.policyVersion}`;
    case "review.awaiting_human": return `${(p.reasons as string[]).length} checks did not pass`;
    default: return "";
  }
}

export default function AuditPage() {
  const [type, setType] = useState("all");
  const [actor, setActor] = useState("all");
  const [open, setOpen] = useState<string | null>(null);
  const audit = useAudit({ type: type === "all" ? undefined : type, actor: actor === "all" ? undefined : actor });
  return (
    <>
      <PageHeader title="Audit log" meta="Events are append-only. Latest 50 shown." />
      <div className="mb-4 flex gap-2">
        <Select value={type} onValueChange={setType}>
          <SelectTrigger size="sm" aria-label="Event type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All events</SelectItem>
            {TYPES.map((t) => <SelectItem key={t} value={t}><span className="font-mono text-xs">{t}</span></SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={actor} onValueChange={setActor}>
          <SelectTrigger size="sm" aria-label="Actor"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All actors</SelectItem>
            {ACTORS.map((a) => <SelectItem key={a} value={a}><span className="font-mono text-xs">{a}{a.endsWith(":") ? "*" : ""}</span></SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {audit.error ? (
        <ErrorState error={audit.error} onRetry={() => audit.refetch()} what="The audit log" />
      ) : audit.isLoading ? (
        <div className="flex flex-col gap-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
      ) : audit.data?.items.length === 0 ? (
        <EmptyState message="No events match these filters." />
      ) : (
        <div className="overflow-x-auto border-t">
          <Table className="text-[13px]">
            <TableHeader>
              <TableRow>
                {["Time", "Case", "Review", "Actor", "Event", "Summary"].map((h) => <TableHead key={h} className="h-9 text-xs text-muted-foreground">{h}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {audit.data?.items.map((e) => (
                <Fragment key={e.id}>
                  <TableRow tabIndex={0} aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)} onKeyDown={(k) => k.key === "Enter" && setOpen(open === e.id ? null : e.id)} className="h-10 cursor-pointer hover:bg-accent">
                    <TableCell className="font-mono text-xs tabular" title={formatDateTime(e.createdAt)}>{formatTime(e.createdAt)}</TableCell>
                    <TableCell className="font-mono text-xs">{e.caseRef}</TableCell>
                    <TableCell onClick={(ev) => ev.stopPropagation()}><Link href={`/reviews/${e.reviewId}`} className="text-info"><MonoId value={e.reviewId} /></Link></TableCell>
                    <TableCell className="font-mono text-xs">{e.actor}</TableCell>
                    <TableCell className="font-mono text-xs">{e.type}</TableCell>
                    <TableCell className="max-w-80 truncate text-muted-foreground">{summary(e)}</TableCell>
                  </TableRow>
                  {open === e.id && (
                    <TableRow><TableCell colSpan={6}><JsonViewer value={e.payload} label="payload" /></TableCell></TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
