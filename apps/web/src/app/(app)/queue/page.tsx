"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { RelativeTime } from "@/components/data-display/RelativeTime";
import { StatStrip } from "@/components/data-display/StatStrip";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { StatusBadge, StatusDot } from "@/components/feedback/StatusBadge";
import { PageHeader } from "@/components/layout/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useQueue } from "@/features/reviews/api/queries";
import { SEVERITY, TONE_CLASSES, VERDICT } from "@/features/reviews/presentation";
import { CHECK_REASON } from "@/features/reviews/reasons";
import { ageHours } from "@/lib/formatting/time";
import { cn } from "@/lib/utils";

export default function QueuePage() {
  const queue = useQueue();
  const router = useRouter();
  const [filter, setFilter] = useState("all");
  const items = queue.data ?? [];

  const stats = useMemo(() => {
    const by = (v: string) => items.filter((q) => q.verdict === v).length;
    return [
      { key: "all", label: "Waiting", value: items.length },
      { key: "REJECT", label: "Reject recommended", value: by("REJECT"), tone: "reject" as const },
      { key: "REFER", label: "Refer recommended", value: by("REFER"), tone: "refer" as const },
      { key: "APPROVE", label: "Approve recommended", value: by("APPROVE"), tone: "approve" as const },
      { key: "degraded", label: "Agent failed or degraded", value: items.filter((q) => q.failedChecks.includes("all_steps_ok")).length },
      { key: "old", label: "Waiting over 24 h", value: items.filter((q) => ageHours(q.waitingSince) > 24).length },
    ];
  }, [items]);

  const rows = items.filter((q) =>
    filter === "all" ? true : filter === "degraded" ? q.failedChecks.includes("all_steps_ok") : filter === "old" ? ageHours(q.waitingSince) > 24 : q.verdict === filter,
  );
  const open = (id: string) => router.push(`/reviews/${id}`);

  return (
    <>
      <PageHeader title="Review queue" meta={<span>Reviews waiting for a person, oldest first</span>} />
      {queue.error ? (
        <ErrorState error={queue.error} onRetry={() => queue.refetch()} what="The queue" />
      ) : (
        <>
          <StatStrip stats={stats} selected={filter} onSelect={setFilter} loading={queue.isLoading} />
          {queue.isLoading ? (
            <div className="flex flex-col gap-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-13 w-full" />)}</div>
          ) : items.length === 0 ? (
            <EmptyState message="Nothing is waiting for a decision." />
          ) : rows.length === 0 ? (
            <EmptyState message="No reviews match this filter." />
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table className="text-[13px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {["Applicant", "Recommendation", "Findings", "Why it's here", "Mode", "Waiting", ""].map((h) => (
                      <TableHead key={h} className="h-10 px-4 text-xs font-medium text-muted-foreground">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody className="stagger">
                  {rows.map((q, i) => {
                    const old = ageHours(q.waitingSince) > 24;
                    return (
                      <TableRow
                        key={q.reviewId}
                        style={{ ["--i" as string]: i }}
                        tabIndex={0}
                        role="link"
                        aria-label={`Open review for ${q.applicant}, ${q.caseRef}`}
                        onClick={() => open(q.reviewId)}
                        onKeyDown={(e) => e.key === "Enter" && open(q.reviewId)}
                        className="group h-14 cursor-pointer transition-colors duration-[120ms] hover:bg-accent/70"
                      >
                        <TableCell className="px-4">
                          <div className="font-medium">{q.applicant}</div>
                          <div className="font-mono text-xs text-muted-foreground">{q.caseRef}</div>
                        </TableCell>
                        <TableCell className="px-4">{q.verdict ? <StatusBadge p={VERDICT[q.verdict]} /> : "—"}</TableCell>
                        <TableCell className="px-4">
                          <FindingCounts counts={q.findingCounts} />
                        </TableCell>
                        <TableCell className="min-w-[320px] px-4">
                          <div className="flex flex-wrap gap-1">
                            {q.failedChecks
                              .map((id) => CHECK_REASON[id])
                              .filter((r): r is NonNullable<typeof r> => !!r)
                              .map((r) => (
                                <span
                                  key={r.label}
                                  className={cn("inline-flex h-5 items-center gap-1 rounded-sm border px-1.5 text-xs", TONE_CLASSES[r.tone].badge)}
                                >
                                  {r.label}
                                </span>
                              ))}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 whitespace-nowrap text-muted-foreground">{q.autonomyMode === "HUMAN_APPROVAL_REQUIRED" ? "Approval required" : "On exception"}</TableCell>
                        <TableCell className={cn("px-4 whitespace-nowrap", old ? TONE_CLASSES.refer.text : "text-muted-foreground")}>
                          <span className="inline-flex items-center gap-1.5">
                            {old && <StatusDot tone="refer" />}
                            <RelativeTime iso={q.waitingSince} />
                          </span>
                        </TableCell>
                        <TableCell className="w-8 px-3">
                          <ChevronRight
                            className="size-4 text-muted-foreground opacity-0 transition-opacity duration-[160ms] group-hover:opacity-100 group-focus-visible:opacity-100"
                            aria-hidden
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </>
  );
}

function FindingCounts({ counts }: { counts: Record<string, number> }) {
  const order = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
  const shown = order.filter((s) => counts[s]);
  if (!shown.length) return <span className="text-muted-foreground">None</span>;
  return (
    <span className="inline-flex items-center gap-x-2.5 whitespace-nowrap">
      {shown.map((s) => (
        <span key={s} className="inline-flex items-center gap-1 whitespace-nowrap">
          <StatusDot tone={SEVERITY[s].tone} />
          <span className="tabular">{counts[s]}</span>
          <span className="text-muted-foreground">{SEVERITY[s].label.toLowerCase()}</span>
        </span>
      ))}
    </span>
  );
}
