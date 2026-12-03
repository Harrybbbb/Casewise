"use client";
import Link from "next/link";
import { Fragment, use, useMemo, useState } from "react";
import { MonoId } from "@/components/data-display/MonoId";
import { JsonViewer } from "@/components/data-display/JsonViewer";
import { fieldAnchor } from "@/components/data-display/KeyValueGrid";
import { ErrorState } from "@/components/feedback/ErrorState";
import { InlineAlert } from "@/components/feedback/InlineAlert";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { PageHeader } from "@/components/layout/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CaseOverview } from "@/features/cases/components/CaseOverview";
import { DecisionForm } from "@/features/decisions/components/DecisionForm";
import { DecisionOutcome } from "@/features/decisions/components/DecisionOutcome";
import { useReview } from "@/features/reviews/api/queries";
import { PolicyChecklist } from "@/features/reviews/components/PolicyChecklist";
import { RecommendationPanel } from "@/features/reviews/components/RecommendationPanel";
import { TraceTimeline } from "@/features/reviews/components/TraceTimeline";
import { REVIEW_STATUS } from "@/features/reviews/presentation";
import { buildTrace, flagsFromFindings } from "@/features/reviews/trace";
import { actorLabel, MODE_LABEL } from "@/lib/formatting/labels";
import { formatDuration, formatTime } from "@/lib/formatting/time";

export default function ReviewPage({ params }: { params: Promise<{ reviewId: string }> }) {
  const { reviewId } = use(params);
  const review = useReview(reviewId);
  const [tab, setTab] = useState("trace");
  const trace = useMemo(() => (review.data ? buildTrace(review.data.events) : null), [review.data]);
  const flags = useMemo(() => (trace ? flagsFromFindings(trace.findings) : {}), [trace]);

  const showEvidence = (path: string) => {
    setTab("case");
    const candidates = [path, path.replace(/\.extracted\.\w+$/, "").replace(/\.(issuedOn|expiresOn|status)$/, "")];
    setTimeout(() => {
      for (const c of candidates) {
        const el = document.getElementById(fieldAnchor(c));
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          break;
        }
      }
    }, 50);
  };

  if (review.error) return <ErrorState error={review.error} onRetry={() => review.refetch()} what="This review" />;
  if (!review.data || !trace) return <ReviewSkeleton />;
  const r = review.data;
  const runMs = r.startedAt && trace.lastEventAt && r.recommendation ? new Date(trace.policy ? r.finishedAt ?? trace.lastEventAt : trace.lastEventAt).getTime() - new Date(r.startedAt).getTime() : null;

  return (
    <>
      <PageHeader
        crumbs={[
          { href: "/cases", label: "Cases" },
          { href: `/cases/${r.case.id}`, label: r.case.reference },
          { label: <span className="inline-flex items-center gap-1">Review <MonoId value={r.id} /></span> },
        ]}
        title={`Review of ${r.case.displayName}`}
        meta={
          <>
            <StatusBadge p={REVIEW_STATUS[r.status]} />
            <span>{MODE_LABEL[r.autonomyMode]}</span>
            <span aria-hidden>·</span>
            <span className="font-mono text-xs">{r.policyVersion}</span>
            {runMs !== null && runMs > 0 && (
              <>
                <span aria-hidden>·</span>
                <span className="font-mono text-xs tabular">{formatDuration(runMs)}</span>
              </>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="trace">Trace</TabsTrigger>
              <TabsTrigger value="events">Events <span className="ml-1 text-xs tabular text-muted-foreground">{r.events.length}</span></TabsTrigger>
              <TabsTrigger value="case">Case snapshot</TabsTrigger>
            </TabsList>
            <TabsContent value="trace" className="animate-fade-in pt-4">
              <h2 className="sr-only">Execution trace</h2>
              <TraceTimeline trace={trace} status={r.status} onEvidence={showEvidence} />
            </TabsContent>
            <TabsContent value="events" className="animate-fade-in pt-4">
              <EventsTable review={r} />
            </TabsContent>
            <TabsContent value="case" className="animate-fade-in pt-4">
              <p className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
                Exactly what the agents saw. Snapshot hash <MonoId value={r.caseSnapshotHash} />
              </p>
              <CaseOverview data={r.caseSnapshot} flags={flags} />
            </TabsContent>
          </Tabs>
        </div>

        <aside className="flex min-w-0 flex-col gap-6 self-start rounded-lg border bg-card p-5 lg:sticky lg:top-16">
          <RecommendationPanel review={r} trace={trace} />
          {r.policy && (
            <div className="animate-fade-up border-t pt-4">
              <PolicyChecklist outcome={r.policy.outcome} checks={r.policy.checks} version={r.policy.policyVersion} />
            </div>
          )}
          {r.status === "AWAITING_HUMAN" && !r.decision && (
            <>
              <p className="text-[13px] text-muted-foreground">
                Waiting for a decision because {r.policy?.checks.filter((c) => !c.passed).length ?? 0} policy{" "}
                {r.policy?.checks.filter((c) => !c.passed).length === 1 ? "check" : "checks"} did not pass.
              </p>
              <DecisionForm review={r} />
            </>
          )}
          {r.decision && <DecisionOutcome decision={r.decision} />}
          {r.status === "SUPERSEDED" && (
            <InlineAlert tone="neutral">
              This review was replaced by a newer review of the same case, so it can no longer be decided.{" "}
              {(() => {
                const by = r.events.find((e) => e.type === "review.superseded")?.payload.by as string | undefined;
                return by ? <Link href={`/reviews/${by}`} className="text-info underline-offset-2 hover:underline">Open the current review</Link> : null;
              })()}
            </InlineAlert>
          )}
          {r.status === "FAILED" && <InlineAlert tone="reject">The review failed: {r.failureReason}. Start a new review from the case page.</InlineAlert>}
        </aside>
      </div>
    </>
  );
}

function EventsTable({ review }: { review: NonNullable<ReturnType<typeof useReview>["data"]> }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="overflow-x-auto">
      <p className="mb-2 text-xs text-muted-foreground">Append-only. The trace above is rendered from these events.</p>
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow>
            {["Seq", "Time", "Actor", "Event"].map((h) => <TableHead key={h} className="h-9 text-xs text-muted-foreground">{h}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {review.events.map((e) => (
            <Fragment key={e.seq}>
              <TableRow
                tabIndex={0}
                aria-expanded={open === e.seq}
                onClick={() => setOpen(open === e.seq ? null : e.seq)}
                onKeyDown={(k) => k.key === "Enter" && setOpen(open === e.seq ? null : e.seq)}
                className="h-10 cursor-pointer hover:bg-accent"
              >
                <TableCell className="font-mono text-xs tabular">{e.seq}</TableCell>
                <TableCell className="font-mono text-xs tabular">{formatTime(e.createdAt)}</TableCell>
                <TableCell className="font-mono text-xs">{actorLabel(e.actor)}</TableCell>
                <TableCell className="font-mono text-xs">{e.type}</TableCell>
              </TableRow>
              {open === e.seq && (
                <TableRow>
                  <TableCell colSpan={4} className="bg-background"><JsonViewer value={e.payload} label="payload" /></TableCell>
                </TableRow>
              )}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function ReviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading review">
      <Skeleton className="mb-2 h-3 w-48" />
      <Skeleton className="mb-2 h-6 w-80" />
      <Skeleton className="mb-8 h-3 w-64" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
        <div className="flex flex-col gap-3"><Skeleton className="h-8 w-56" /><Skeleton className="h-24 w-full" /></div>
      </div>
    </div>
  );
}
