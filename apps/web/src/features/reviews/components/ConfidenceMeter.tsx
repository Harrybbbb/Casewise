import { cn } from "@/lib/utils";

/** 10 segments, filled = round(confidence × 10), plus the number. No gradient. */
export function ConfidenceMeter({ value }: { value: number }) {
  const filled = Math.round(value * 10);
  return (
    <div className="flex items-center gap-2" role="meter" aria-valuemin={0} aria-valuemax={1} aria-valuenow={value} aria-label="Confidence">
      <span className="text-xs text-muted-foreground">Confidence</span>
      <span className="flex gap-0.5" aria-hidden>
        {Array.from({ length: 10 }).map((_, i) => (
          <span
            key={i}
            className={cn("h-3 w-1.5 origin-bottom rounded-[1px]", i < filled ? "animate-segment-fill bg-foreground/75" : "bg-border")}
            style={{ animationDelay: `${i * 40}ms` }}
          />
        ))}
      </span>
      <span className="font-mono text-xs tabular">{value.toFixed(2)}</span>
    </div>
  );
}
