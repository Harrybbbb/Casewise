"use client";
import { useRouter } from "next/navigation";
import { MonoId } from "@/components/data-display/MonoId";
import { RelativeTime } from "@/components/data-display/RelativeTime";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { PageHeader } from "@/components/layout/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useQueue } from "@/features/reviews/api/queries";
import { TONE_CLASSES, VERDICT } from "@/features/reviews/presentation";
import { MODE_LABEL } from "@/lib/formatting/labels";
import { ageHours } from "@/lib/formatting/time";
import { cn } from "@/lib/utils";

export default function QueuePage() {
  const queue = useQueue();
  const router = useRouter();
  return (
    <>
      <PageHeader title="Review queue" meta={queue.data && <span className="tabular">{queue.data.length} waiting · oldest first</span>} />
      {queue.error ? (
        <ErrorState error={queue.error} onRetry={() => queue.refetch()} what="The queue" />
      ) : queue.isLoading ? (
        <div className="flex flex-col gap-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
      ) : queue.data?.length === 0 ? (
        <EmptyState message="Nothing is waiting for a decision." />
      ) : (
        <div className="overflow-x-auto border-t">
          <Table className="text-[13px]">
            <TableHeader>
              <TableRow>
                {["Case", "Applicant", "Recommendation", "Why it's here", "Mode", "Waiting"].map((h) => <TableHead key={h} className="h-9 text-xs text-muted-foreground">{h}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {queue.data?.map((q) => (
                <TableRow key={q.reviewId} tabIndex={0} role="link" onClick={() => router.push(`/reviews/${q.reviewId}`)} onKeyDown={(e) => e.key === "Enter" && router.push(`/reviews/${q.reviewId}`)} className="h-10 cursor-pointer hover:bg-accent">
                  <TableCell><MonoId value={q.caseRef} full /></TableCell>
                  <TableCell className="font-medium">{q.applicant}</TableCell>
                  <TableCell>{q.verdict ? <StatusBadge p={VERDICT[q.verdict]} /> : "—"}</TableCell>
                  <TableCell className="max-w-80 truncate text-muted-foreground" title={q.reasons.join("\n")}>
                    {q.reasons[0] ?? "—"}
                    {q.reasons.length > 1 && <span className="ml-1 text-xs">+{q.reasons.length - 1}</span>}
                  </TableCell>
                  <TableCell>{MODE_LABEL[q.autonomyMode]}</TableCell>
                  <TableCell className={cn(ageHours(q.waitingSince) > 24 ? TONE_CLASSES.refer.text : "text-muted-foreground")}>
                    <RelativeTime iso={q.waitingSince} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
