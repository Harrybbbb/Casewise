import type { ReactNode } from "react";
import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE_CLASSES, type Tone } from "@/features/reviews/presentation";

const ICON = { neutral: Info, info: Info, approve: Info, refer: CircleAlert, reject: TriangleAlert };

export function InlineAlert({ tone = "refer", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  const Icon = ICON[tone];
  return (
    <div role="status" className={cn("flex gap-2 rounded-md border px-3 py-2 text-[13px] leading-5", TONE_CLASSES[tone].subtle, TONE_CLASSES[tone].border, className)}>
      <Icon className={cn("mt-0.5 size-4 shrink-0", TONE_CLASSES[tone].text)} strokeWidth={1.75} aria-hidden />
      <div className="text-foreground">{children}</div>
    </div>
  );
}
