"use client";
import Link from "next/link";
import { Fragment, useState } from "react";
import { MonoId } from "@/components/data-display/MonoId";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { PageHeader } from "@/components/layout/PageHeader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAudit } from "@/features/reviews/api/queries";
import { actorName, describeEvent, EventDetails, TechnicalDetails } from "@/features/reviews/components/EventTimeline";
import { formatDateTime, formatTime } from "@/lib/formatting/time";

const TYPES = [
  "review.created", "review.planned", "step.started", "step.attempt_failed", "step.completed", "step.failed", "handoff",
  "recommendation.produced", "policy.evaluated", "action.executed", "review.awaiting_human", "decision.recorded", "review.closed", "review.failed", "review.superseded",
];
const ACTORS = ["supervisor", "agent:", "policy:", "user:"];

const TYPE_LABEL: Record<string, string> = {
  "review.created": "Review created",
  "review.planned": "Plan set",
  "step.started": "Agent started",
  "step.attempt_failed": "Agent attempt failed",
  "step.completed": "Agent finished",
  "step.failed": "Agent failed",
  handoff: "Findings handed over",
  "recommendation.produced": "Recommendation made",
  "policy.evaluated": "Policy checked",
  "action.executed": "Approved automatically",
  "review.awaiting_human": "Sent for a decision",
  "decision.recorded": "Decision recorded",
  "review.closed": "Review closed",
  "review.failed": "Review failed",
  "review.superseded": "Review superseded",
};
const ACTOR_LABEL: Record<string, string> = { supervisor: "Supervisor", "agent:": "Agents", "policy:": "Decision policy", "user:": "People" };

export default function AuditPage() {
  const [type, setType] = useState("all");
  const [actor, setActor] = useState("all");
  const [open, setOpen] = useState<string | null>(null);
  const audit = useAudit({ type: type === "all" ? undefined : type, actor: actor === "all" ? undefined : actor });
  return (
    <>
      <PageHeader title="Audit log" meta="Everything every review did, newest first. This history cannot be edited." />
      <div className="mb-4 flex gap-2">
        <Select value={type} onValueChange={setType}>
          <SelectTrigger size="sm" aria-label="Event type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All events</SelectItem>
            {TYPES.map((t) => <SelectItem key={t} value={t}>{TYPE_LABEL[t] ?? t}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={actor} onValueChange={setActor}>
          <SelectTrigger size="sm" aria-label="Actor"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All actors</SelectItem>
            {ACTORS.map((a) => <SelectItem key={a} value={a}>{ACTOR_LABEL[a]}</SelectItem>)}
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
                {["Time", "Case", "Review", "Who", "What happened", "Detail"].map((h) => <TableHead key={h} className="h-9 text-xs text-muted-foreground">{h}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {audit.data?.items.map((e) => (
                <Fragment key={e.id}>
                  <TableRow tabIndex={0} aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)} onKeyDown={(k) => k.key === "Enter" && setOpen(open === e.id ? null : e.id)} className="h-10 cursor-pointer hover:bg-accent">
                    <TableCell className="font-mono text-xs tabular" title={formatDateTime(e.createdAt)}>{formatTime(e.createdAt)}</TableCell>
                    <TableCell className="font-mono text-xs">{e.caseRef}</TableCell>
                    <TableCell onClick={(ev) => ev.stopPropagation()}><Link href={`/reviews/${e.reviewId}`} className="text-info"><MonoId value={e.reviewId} /></Link></TableCell>
                    <TableCell className="whitespace-nowrap">{actorName(e.actor)}</TableCell>
                    <TableCell className="font-medium">{describeEvent(e).title}</TableCell>
                    <TableCell className="max-w-80 truncate text-muted-foreground">{describeEvent(e).summary}</TableCell>
                  </TableRow>
                  {open === e.id && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={6} className="bg-background p-0">
                        <div className="animate-fade-in px-4 py-3 whitespace-normal">
                          <EventDetails event={e} />
                          <TechnicalDetails value={e.payload} />
                        </div>
                      </TableCell>
                    </TableRow>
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
