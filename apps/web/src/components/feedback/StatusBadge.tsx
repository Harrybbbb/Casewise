import { cn } from "@/lib/utils";
import { type Presentation, TONE_CLASSES } from "@/features/reviews/presentation";

/** Single source for verdict, status and severity badges. Colour always comes with an icon and a label. */
export function StatusBadge({ p, className, label }: { p: Presentation; className?: string; label?: string }) {
  const Icon = p.icon;
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-sm border px-1.5 text-xs font-medium whitespace-nowrap",
        TONE_CLASSES[p.tone].badge,
        className,
      )}
    >
      {Icon ? (
        <Icon className="size-3" strokeWidth={2} aria-hidden />
      ) : (
        <StatusDot tone={p.tone} pulse={p.tone === "info"} />
      )}
      {label ?? p.label}
    </span>
  );
}

export function StatusDot({ tone, pulse, className }: { tone: Presentation["tone"]; pulse?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-1.5 shrink-0 rounded-full transition-colors duration-[180ms]",
        TONE_CLASSES[tone].dot,
        pulse && "animate-status-pulse",
        className,
      )}
    />
  );
}
