import type { DecisionDto } from "@reviewer/contracts";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { formatTime, formatDateTime } from "@/lib/formatting/time";
import { ACTION_LABEL, actorLabel } from "@/lib/formatting/labels";
import { cn } from "@/lib/utils";
import { DECISION_TONE, TONE_CLASSES } from "@/features/reviews/presentation";
import { Check, CircleX, UserRound } from "lucide-react";

export function DecisionOutcome({ decision }: { decision: DecisionDto }) {
  const tone = DECISION_TONE[decision.action] ?? "neutral";
  const byPolicy = decision.actorType === "POLICY";
  return (
    <section aria-labelledby="outcome-title" className="flex flex-col gap-2 border-t pt-4 text-[13px]">
      <h2 id="outcome-title" className="text-base font-semibold">Decision</h2>
      <div className="flex items-center gap-2">
        <StatusBadge p={{ label: ACTION_LABEL[decision.action], icon: decision.action === "REJECT" ? CircleX : decision.action === "APPROVE" ? Check : UserRound, tone }} />
        <span>
          {byPolicy ? "Approved by" : `${ACTION_LABEL[decision.action]} by`}{" "}
          <span className="font-mono text-xs">{byPolicy ? decision.policyVersion : actorLabel(decision.actor)}</span> at{" "}
          <time dateTime={decision.createdAt} className="tabular" title={formatDateTime(decision.createdAt)}>{formatTime(decision.createdAt)}</time>
        </span>
      </div>
      <p className="text-muted-foreground">{decision.rationale}</p>
      {!decision.agreesWithRecommendation && !byPolicy && (
        <p className={cn("text-xs font-medium", TONE_CLASSES.refer.text)}>Overrode recommendation</p>
      )}
    </section>
  );
}
