"use client";
import { StatusDot } from "@/components/feedback/StatusBadge";
import { cn } from "@/lib/utils";
import type { Tone } from "@/features/reviews/presentation";

export interface Stat {
  key: string;
  label: string;
  value: number | string;
  tone?: Tone;
  hint?: string;
}

/** One bordered strip of real counts. Segments act as filters when `onSelect` is given. */
export function StatStrip({ stats, selected, onSelect, loading }: {
  stats: Stat[];
  selected?: string;
  onSelect?: (key: string) => void;
  loading?: boolean;
}) {
  return (
    <div
      role={onSelect ? "tablist" : undefined}
      aria-label="Summary"
      className="mb-5 grid overflow-hidden rounded-lg border bg-card"
      style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}
    >
      {stats.map((s, i) => {
        const active = selected === s.key;
        const Tag = onSelect ? "button" : "div";
        return (
          <Tag
            key={s.key}
            type={onSelect ? "button" : undefined}
            role={onSelect ? "tab" : undefined}
            aria-selected={onSelect ? active : undefined}
            onClick={onSelect ? () => onSelect(s.key) : undefined}
            className={cn(
              "group relative flex min-w-0 flex-col gap-1 px-4 py-3 text-left transition-colors duration-[160ms]",
              i > 0 && "border-l",
              onSelect && "hover:bg-accent/60",
              active && "bg-accent",
            )}
          >
            <span className="flex items-center gap-1.5 truncate text-xs font-medium text-muted-foreground">
              {s.tone && <StatusDot tone={s.tone} />}
              {s.label}
            </span>
            <span
              key={loading ? "l" : String(s.value)}
              className={cn("animate-fade-in text-2xl font-semibold tracking-[-0.01em] tabular", loading && "text-muted-foreground/40")}
            >
              {loading ? "–" : s.value}
            </span>
            {s.hint && <span className="truncate text-xs text-muted-foreground">{s.hint}</span>}
            <span
              aria-hidden
              className={cn(
                "absolute inset-x-0 bottom-0 h-0.5 origin-left bg-foreground transition-transform duration-[220ms] ease-[cubic-bezier(0.2,0,0,1)]",
                active ? "scale-x-100" : "scale-x-0",
              )}
            />
          </Tag>
        );
      })}
    </div>
  );
}
