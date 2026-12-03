import { Check, X } from "lucide-react";
import type { PolicyCheck } from "@reviewer/contracts";
import { cn } from "@/lib/utils";
import { TONE_CLASSES } from "../presentation";

export function PolicyChecklist({ outcome, checks, version }: { outcome: string; checks: PolicyCheck[]; version: string }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">Policy</h3>
        <span className="text-xs text-muted-foreground">
          {outcome === "AUTO_EXECUTE" ? "Auto-execute" : "Human required"} · <span className="font-mono">{version}</span>
        </span>
      </div>
      <ul className="stagger flex flex-col gap-2">
        {checks.map((c, i) => (
          <li key={c.id} style={{ ["--i" as string]: i }} className="grid grid-cols-[16px_minmax(0,1fr)] gap-2 text-[13px]">
            {c.passed ? (
              <Check className={cn("mt-0.5 size-4", TONE_CLASSES.approve.text)} strokeWidth={2} aria-label="Passed" />
            ) : (
              <X className={cn("mt-0.5 size-4", TONE_CLASSES.reject.text)} strokeWidth={2} aria-label="Did not pass" />
            )}
            <span>
              {c.label}
              <span className="block text-xs text-muted-foreground">{c.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
