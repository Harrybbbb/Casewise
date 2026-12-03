"use client";
import { useState } from "react";
import { actionAgreesWith, type DecisionAction, type ReviewDetail } from "@reviewer/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { InlineAlert } from "@/components/feedback/InlineAlert";
import { ApiClientError } from "@/lib/api/client";
import { ACTION_LABEL } from "@/lib/formatting/labels";
import { useRecordDecision } from "@/features/reviews/api/queries";

const DEFAULT_FOR: Record<string, DecisionAction> = { APPROVE: "APPROVE", REJECT: "REJECT", REFER: "REFER_FURTHER" };

export function DecisionForm({ review }: { review: ReviewDetail }) {
  const verdict = review.recommendation?.verdict;
  const [action, setAction] = useState<DecisionAction>(verdict ? DEFAULT_FOR[verdict]! : "REFER_FURTHER");
  const [rationale, setRationale] = useState("");
  const [ack, setAck] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [touched, setTouched] = useState(false);
  const record = useRecordDecision(review.id);

  const override = verdict ? !actionAgreesWith(action, verdict) : true;
  const rationaleError = rationale.trim().length < 10 ? "Write at least 10 characters." : null;
  const canSubmit = !rationaleError && (!override || ack);

  return (
    <section aria-labelledby="decision-title" className="flex flex-col gap-4 border-t pt-4">
      <h2 id="decision-title" className="text-base font-semibold">Your decision</h2>
      <RadioGroup value={action} onValueChange={(v) => { setAction(v as DecisionAction); setAck(false); }} className="flex flex-wrap gap-4" aria-label="Decision">
        {(["APPROVE", "REJECT", "REFER_FURTHER"] as DecisionAction[]).map((a) => (
          <label key={a} className="flex items-center gap-2 text-sm">
            <RadioGroupItem value={a} /> {ACTION_LABEL[a]}
          </label>
        ))}
      </RadioGroup>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="rationale" className="text-xs font-medium text-muted-foreground">Rationale</Label>
        <Textarea
          id="rationale"
          value={rationale}
          onChange={(e) => setRationale(e.target.value)}
          onBlur={() => setTouched(true)}
          rows={3}
          aria-invalid={touched && !!rationaleError}
          aria-describedby="rationale-help"
          placeholder="What did you check, and why this decision?"
        />
        <p id="rationale-help" className={touched && rationaleError ? "text-xs text-reject" : "text-xs text-muted-foreground"}>
          {touched && rationaleError ? rationaleError : "Required. Recorded in the audit log with your name."}
        </p>
      </div>
      {override && verdict && (
        <label className="flex items-start gap-2 text-[13px]">
          <Checkbox checked={ack} onCheckedChange={(c) => setAck(c === true)} className="mt-0.5" />
          <span>I am overriding the recommendation ({verdict.toLowerCase()}) and accept that this is flagged in the audit log.</span>
        </label>
      )}
      {record.error && (
        <InlineAlert tone="reject">{record.error instanceof ApiClientError ? record.error.message : "The decision could not be recorded."}</InlineAlert>
      )}
      <div>
        <Button className="h-9" disabled={!canSubmit || record.isPending} onClick={() => setConfirm(true)}>Record decision</Button>
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ACTION_LABEL[action]} {review.case.reference}?</AlertDialogTitle>
            <AlertDialogDescription>
              This closes the review and records your decision{override ? " as an override of the recommendation" : ""}. It can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => record.mutate({ action, rationale: rationale.trim(), acknowledgeOverride: override ? ack : undefined })}>
              Record decision
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
