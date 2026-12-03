"use client";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import type { CaseListItem } from "@reviewer/contracts";
import { RelativeTime } from "@/components/data-display/RelativeTime";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CUSTOMER_TYPE_LABEL } from "@/lib/formatting/labels";
import { REVIEW_STATUS, VERDICT } from "@/features/reviews/presentation";

const COLS = ["Applicant", "Type", "Country", "Last review", "Recommendation", "Updated", ""];

export function CasesTable({ rows, loading }: { rows?: CaseListItem[]; loading?: boolean }) {
  const router = useRouter();
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {COLS.map((c) => (
              <TableHead key={c} className="h-10 px-4 text-xs font-medium text-muted-foreground">{c}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody className="stagger">
          {loading &&
            Array.from({ length: 6 }).map((_, i) => (
              <TableRow key={i} className="h-14">
                {COLS.map((c) => (
                  <TableCell key={c} className="px-4"><Skeleton className="h-3.5 w-20" /></TableCell>
                ))}
              </TableRow>
            ))}
          {rows?.map((c, i) => (
            <TableRow
              key={c.id}
              style={{ ["--i" as string]: i }}
              tabIndex={0}
              role="link"
              aria-label={`Open ${c.reference}, ${c.displayName}`}
              onClick={() => router.push(`/cases/${c.id}`)}
              onKeyDown={(e) => e.key === "Enter" && router.push(`/cases/${c.id}`)}
              className="group h-14 cursor-pointer transition-colors duration-[120ms] hover:bg-accent/70"
            >
              <TableCell className="px-4">
                <div className="font-medium">{c.displayName}</div>
                <div className="font-mono text-xs text-muted-foreground">{c.reference}</div>
              </TableCell>
              <TableCell className="px-4">{CUSTOMER_TYPE_LABEL[c.customerType]}</TableCell>
              <TableCell className="px-4 font-mono text-xs">{c.country}</TableCell>
              <TableCell className="px-4">
                {c.lastReview ? <StatusBadge p={REVIEW_STATUS[c.lastReview.status]} /> : <span className="text-muted-foreground">Not reviewed</span>}
              </TableCell>
              <TableCell className="px-4">
                {c.lastReview?.verdict ? <StatusBadge p={VERDICT[c.lastReview.verdict]} /> : <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell className="px-4 text-muted-foreground"><RelativeTime iso={c.updatedAt} /></TableCell>
              <TableCell className="w-8 px-3">
                <ChevronRight className="size-4 text-muted-foreground opacity-0 transition-opacity duration-[160ms] group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
