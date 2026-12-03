"use client";
import { useEffect, useState } from "react";
import { formatDateTime, relativeTime } from "@/lib/formatting/time";

export function RelativeTime({ iso, className }: { iso: string; className?: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  return (
    <time dateTime={iso} title={formatDateTime(iso)} className={className ?? "tabular"} suppressHydrationWarning>
      {relativeTime(iso)}
    </time>
  );
}
