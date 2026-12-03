"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatStrip } from "@/components/data-display/StatStrip";
import { useCases } from "@/features/cases/api/queries";
import { CasesTable } from "@/features/cases/components/CasesTable";
import { NewCaseDialog } from "@/features/cases/components/NewCaseDialog";
import { REVIEW_STATUS } from "@/features/reviews/presentation";

export default function CasesPage() {
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const cases = useCases({ q, type: type === "all" ? "" : type, status: status === "all" ? "" : status });
  const filtered = q !== "" || type !== "all" || status !== "all";
  const all = useCases({});
  const stats = useMemo(() => {
    const list = all.data ?? [];
    const by = (st: string) => list.filter((c) => c.lastReview?.status === st).length;
    return [
      { key: "all", label: "All cases", value: list.length },
      { key: "AWAITING_HUMAN", label: "Needs decision", value: by("AWAITING_HUMAN"), tone: "refer" as const },
      { key: "RUNNING", label: "Running", value: by("RUNNING") + by("QUEUED") + by("RECOMMENDED"), tone: "info" as const },
      { key: "CLOSED", label: "Closed", value: by("CLOSED") + by("AUTO_DECIDED") },
      { key: "NONE", label: "Not reviewed", value: list.filter((c) => !c.lastReview).length },
    ];
  }, [all.data]);

  return (
    <>
      <PageHeader
        title="Cases"
        meta={cases.data && <span className="tabular">{cases.data.length} {cases.data.length === 1 ? "case" : "cases"}</span>}
        actions={<NewCaseDialog />}
      />
      <StatStrip stats={stats} selected={status} onSelect={setStatus} loading={all.isLoading} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reference or name" aria-label="Search cases" className="h-8 w-64 pl-8" />
        </div>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger size="sm" aria-label="Type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="INDIVIDUAL">Individual</SelectItem>
            <SelectItem value="BUSINESS">Business</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger size="sm" aria-label="Last review"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any last review</SelectItem>
            <SelectItem value="NONE">Not reviewed</SelectItem>
            {(["AWAITING_HUMAN", "RUNNING", "CLOSED", "FAILED"] as const).map((s) => (
              <SelectItem key={s} value={s}>{REVIEW_STATUS[s].label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {cases.error ? (
        <ErrorState error={cases.error} onRetry={() => cases.refetch()} what="Cases" />
      ) : cases.data?.length === 0 ? (
        filtered ? (
          <EmptyState
            message="No cases match these filters."
            action={<Button size="sm" variant="outline" onClick={() => { setQ(""); setType("all"); setStatus("all"); }}>Clear filters</Button>}
          />
        ) : (
          <EmptyState
            message="No cases yet. Load a sample case to see a review end to end."
            action={<NewCaseDialog trigger={<Button size="sm">Load sample</Button>} />}
          />
        )
      ) : (
        <CasesTable rows={cases.data} loading={cases.isLoading} />
      )}
    </>
  );
}
