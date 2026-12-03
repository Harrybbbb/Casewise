"use client";
import { useRouter } from "next/navigation";
import type { CaseListItem } from "@reviewer/contracts";
import { MonoId } from "@/components/data-display/MonoId";
import { RelativeTime } from "@/components/data-display/RelativeTime";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { CUSTOMER_TYPE_LABEL } from "@/lib/formatting/labels";
import { REVIEW_STATUS, VERDICT } from "@/features/reviews/presentation";

const COLS = ["Reference", "Applicant", "Type", "Country", "Last review", "Recommendation", "Updated"];

export function CasesTable({ rows, loading }: { rows?: CaseListItem[]; loading?: boolean }) {
  const router = useRouter();
  return (
    <div className="overflow-x-auto border-t">
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow>
            {COLS.map((c) => (
              <TableHead key={c} className="h-9 text-xs font-medium text-muted-foreground">{c}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading &&
            Array.from({ length: 6 }).map((_, i) => (
              <TableRow key={i} className="h-10">
                {COLS.map((c) => (
                  <TableCell key={c}><Skeleton className="h-3.5 w-20" /></TableCell>
                ))}
              </TableRow>
            ))}
          {rows?.map((c) => (
            <TableRow
              key={c.id}
              tabIndex={0}
              role="link"
              aria-label={`Open ${c.reference}, ${c.displayName}`}
              onClick={() => router.push(`/cases/${c.id}`)}
              onKeyDown={(e) => e.key === "Enter" && router.push(`/cases/${c.id}`)}
              className="h-10 cursor-pointer hover:bg-accent"
            >
              <TableCell><MonoId value={c.reference} full /></TableCell>
              <TableCell className="font-medium">{c.displayName}</TableCell>
              <TableCell>{CUSTOMER_TYPE_LABEL[c.customerType]}</TableCell>
              <TableCell className="font-mono text-xs">{c.country}</TableCell>
              <TableCell>
                {c.lastReview ? <StatusBadge p={REVIEW_STATUS[c.lastReview.status]} /> : <span className="text-muted-foreground">Not reviewed</span>}
              </TableCell>
              <TableCell>
                {c.lastReview?.verdict ? <StatusBadge p={VERDICT[c.lastReview.verdict]} /> : <span className="text-muted-foreground">Not reviewed</span>}
              </TableCell>
              <TableCell className="text-muted-foreground"><RelativeTime iso={c.updatedAt} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
