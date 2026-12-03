"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { AutonomyMode } from "@reviewer/contracts";
import { RelativeTime } from "@/components/data-display/RelativeTime";
import { ErrorState } from "@/components/feedback/ErrorState";
import { InlineAlert } from "@/components/feedback/InlineAlert";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCase } from "@/features/cases/api/queries";
import { CaseOverview, DocumentsTable } from "@/features/cases/components/CaseOverview";
import { useAppConfig, useReview, useStartReview } from "@/features/reviews/api/queries";
import { ConfidenceMeter } from "@/features/reviews/components/ConfidenceMeter";
import { REVIEW_STATUS, SEVERITY, VERDICT } from "@/features/reviews/presentation";
import { buildTrace, flagsFromFindings } from "@/features/reviews/trace";
import { ApiClientError } from "@/lib/api/client";
import { ACTION_LABEL, actorLabel, CUSTOMER_TYPE_LABEL, MODE_LABEL, PRODUCT_LABEL } from "@/lib/formatting/labels";
import { formatDateTime } from "@/lib/formatting/time";

const ACTIVE = ["QUEUED", "RUNNING", "RECOMMENDED"];

export default function CasePage({ params }: { params: Promise<{ caseId: string }> }) {
  const { caseId } = use(params);
  const c = useCase(caseId);
  const config = useAppConfig();
  const latestReview = useReview(c.data?.latest?.id);
  const start = useStartReview(caseId);
  const router = useRouter();
  const [mode, setMode] = useState<AutonomyMode | null>(null);
  useEffect(() => {
    if (!mode && config.data) setMode(config.data.defaultAutonomyMode);
  }, [config.data, mode]);
  const flags = useMemo(() => (latestReview.data ? flagsFromFindings(buildTrace(latestReview.data.events).findings) : {}), [latestReview.data]);

  if (c.error) return <ErrorState error={c.error} onRetry={() => c.refetch()} what="This case" />;
  if (!c.data) return <Skeleton className="h-96 w-full" />;
  const d = c.data;
  const active = d.latest && ACTIVE.includes(d.latest.status);
  const awaiting = d.latest?.status === "AWAITING_HUMAN";
  const counts = d.latest?.findingCounts ?? {};

  const startButton = (
    <Button
      className="h-9"
      disabled={!!active || start.isPending || !mode}
      onClick={() => mode && start.mutate(mode, { onSuccess: ({ reviewId }) => router.push(`/reviews/${reviewId}`) })}
    >
      Start review
    </Button>
  );

  return (
    <>
      <PageHeader
        crumbs={[{ href: "/cases", label: "Cases" }, { label: d.reference }]}
        title={d.displayName}
        meta={
          <>
            <span>{CUSTOMER_TYPE_LABEL[d.customerType]}</span>
            <span aria-hidden>·</span>
            <span>{PRODUCT_LABEL[d.data.profile.productRequested]}</span>
            <span aria-hidden>·</span>
            <span>Created {formatDateTime(d.createdAt)}</span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1.5">
              Last review: {d.latest ? <StatusBadge p={REVIEW_STATUS[d.latest.status]} /> : "none"}
            </span>
          </>
        }
        actions={
          awaiting ? (
            <Button asChild className="h-9">
              <Link href={`/reviews/${d.latest!.id}`}>
                Decide open review <ArrowRight aria-hidden />
              </Link>
            </Button>
          ) : (
          <>
            <Select value={mode ?? undefined} onValueChange={(v) => setMode(v as AutonomyMode)}>
              <SelectTrigger aria-label="Autonomy mode" className="h-9 w-60"><SelectValue placeholder="Mode" /></SelectTrigger>
              <SelectContent>
                {(Object.keys(MODE_LABEL) as AutonomyMode[]).map((m) => <SelectItem key={m} value={m}>{MODE_LABEL[m]}</SelectItem>)}
              </SelectContent>
            </Select>
            {active ? (
              <Tooltip>
                <TooltipTrigger asChild><span tabIndex={0}>{startButton}</span></TooltipTrigger>
                <TooltipContent>A review is already running for this case.</TooltipContent>
              </Tooltip>
            ) : (
              startButton
            )}
          </>
          )
        }
      />
      {awaiting && (
        <InlineAlert tone="refer" className="mb-4">
          This case has a review waiting for a decision. A new review can start once that decision is recorded.
        </InlineAlert>
      )}
      {start.error && (
        <InlineAlert tone="reject" className="mb-4">{start.error instanceof ApiClientError ? start.error.message : "The review could not be started."}</InlineAlert>
      )}
      {d.data.simulate && (
        <InlineAlert tone="info" className="mb-4">
          This sample injects a fault for demonstration: <span className="font-mono text-xs">{d.data.simulate.agent} / {d.data.simulate.fault}</span> (honoured only when fault injection is allowed).
        </InlineAlert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Tabs defaultValue="overview" className="min-w-0">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="documents">Documents <span className="ml-1 text-xs tabular text-muted-foreground">{d.data.documents.length}</span></TabsTrigger>
            <TabsTrigger value="reviews">Reviews <span className="ml-1 text-xs tabular text-muted-foreground">{d.reviews.length}</span></TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="animate-fade-in pt-4"><CaseOverview data={d.data} flags={flags} /></TabsContent>
          <TabsContent value="documents" className="animate-fade-in pt-4"><DocumentsTable data={d.data} flags={flags} /></TabsContent>
          <TabsContent value="reviews" className="animate-fade-in pt-4">
            {d.reviews.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">No reviews yet. Choose a mode and start a review.</p>
            ) : (
              <div className="overflow-x-auto">
                <Table className="text-[13px]">
                  <TableHeader>
                    <TableRow>
                      {["Started", "Mode", "Status", "Verdict", "Decision", "Decided by"].map((h) => <TableHead key={h} className="h-9 text-xs text-muted-foreground">{h}</TableHead>)}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.reviews.map((r) => (
                      <TableRow key={r.id} tabIndex={0} role="link" onClick={() => router.push(`/reviews/${r.id}`)} onKeyDown={(e) => e.key === "Enter" && router.push(`/reviews/${r.id}`)} className="h-10 cursor-pointer hover:bg-accent">
                        <TableCell><RelativeTime iso={r.createdAt} /></TableCell>
                        <TableCell>{MODE_LABEL[r.autonomyMode]}</TableCell>
                        <TableCell><StatusBadge p={REVIEW_STATUS[r.status]} /></TableCell>
                        <TableCell>{r.verdict ? <StatusBadge p={VERDICT[r.verdict]} /> : <span className="text-muted-foreground">—</span>}</TableCell>
                        <TableCell>{r.decisionAction ? ACTION_LABEL[r.decisionAction as keyof typeof ACTION_LABEL] : <span className="text-muted-foreground">—</span>}</TableCell>
                        <TableCell className="font-mono text-xs">{r.decidedBy ? actorLabel(r.decidedBy) : <span className="font-sans text-muted-foreground">—</span>}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <aside className="flex flex-col gap-3 self-start rounded-lg border bg-card p-5 lg:sticky lg:top-16">
          <h2 className="text-base font-semibold">Latest recommendation</h2>
          {!d.latest ? (
            <p className="text-[13px] text-muted-foreground">Not reviewed yet.</p>
          ) : !d.latest.verdict ? (
            <p className="text-[13px] text-muted-foreground">{active ? "The review is running." : "No recommendation was produced."}</p>
          ) : (
            <>
              <StatusBadge p={VERDICT[d.latest.verdict]} className="h-6 text-[13px]" />
              {d.latest.confidence !== null && <ConfidenceMeter value={d.latest.confidence} />}
              <p className="text-[13px] text-muted-foreground">
                {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const)
                  .filter((s) => counts[s])
                  .map((s) => `${counts[s]} ${SEVERITY[s].label.toLowerCase()}`)
                  .join(" · ") || "No findings"}
              </p>
            </>
          )}
          {d.latest && (
            <Link href={`/reviews/${d.latest.id}`} className="inline-flex items-center gap-1 text-[13px] text-info underline-offset-4 hover:underline">
              Open review <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}
