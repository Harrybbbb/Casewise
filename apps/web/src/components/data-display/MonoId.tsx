"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function truncateMiddle(value: string, head = 8, tail = 4) {
  return value.length <= head + tail + 1 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}

/** Mono id with middle truncation, full value in a tooltip, copy on hover. */
export function MonoId({ value, full, className }: { value: string; full?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className={cn("group inline-flex items-center gap-1 font-mono text-xs tabular", className)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0}>{full ? value : truncateMiddle(value)}</span>
        </TooltipTrigger>
        <TooltipContent className="font-mono text-xs">{value}</TooltipContent>
      </Tooltip>
      <button
        type="button"
        aria-label={`Copy ${value}`}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          void navigator.clipboard?.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
        className="rounded-sm p-0.5 text-muted-foreground opacity-0 transition-opacity duration-[120ms] group-hover:opacity-100 focus-visible:opacity-100"
      >
        {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
      </button>
    </span>
  );
}
