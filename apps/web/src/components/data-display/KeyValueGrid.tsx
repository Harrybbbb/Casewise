import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TONE_CLASSES, type Tone } from "@/features/reviews/presentation";

export interface KeyValueItem {
  label: string;
  value: ReactNode;
  /** JSON path into the case; used as anchor and for finding highlights. */
  path?: string;
  mono?: boolean;
}

export const fieldAnchor = (path: string) => `field-${path.replace(/[^\w]+/g, "-")}`;

/** <dl> in two columns. Missing values render "Not provided", never blank. Flagged fields get a 2 px rule. */
export function KeyValueGrid({ items, flags = {} }: { items: KeyValueItem[]; flags?: Record<string, Tone> }) {
  return (
    <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
      {items.map((it) => {
        const tone = it.path ? flags[it.path] : undefined;
        const empty = it.value === undefined || it.value === null || it.value === "";
        return (
          <div
            key={it.label}
            id={it.path ? fieldAnchor(it.path) : undefined}
            className={cn(
              "grid scroll-mt-24 grid-cols-[160px_minmax(0,1fr)] items-baseline gap-3 border-l-2 border-l-transparent py-1.5 pl-2",
              tone && TONE_CLASSES[tone].rule,
            )}
          >
            <dt className="text-xs font-medium text-muted-foreground">{it.label}</dt>
            <dd className={cn("min-w-0 truncate text-sm", it.mono && "font-mono text-[13px] tabular")}>
              {empty ? <span className="text-muted-foreground italic">Not provided</span> : it.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
