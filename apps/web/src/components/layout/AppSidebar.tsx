"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useQueue } from "@/features/reviews/api/queries";
import { NAV } from "./nav";

export function AppSidebar() {
  const pathname = usePathname();
  const queue = useQueue();
  return (
    <aside className="sticky top-0 hidden h-svh w-[232px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
      <div className="flex h-12 items-center gap-2 px-4">
        <span aria-hidden className="grid size-5 place-items-center rounded-sm border border-foreground/70">
          <span className="size-2 rounded-[2px] bg-foreground/80" />
        </span>
        <span className="text-sm font-semibold text-foreground">Case Reviewer</span>
      </div>
      <nav aria-label="Main" className="flex flex-col gap-0.5 px-2 py-2">
        {NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-8 items-center gap-2 rounded-md px-2 text-[13px] transition-colors duration-[120ms] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
              )}
            >
              <Icon className="size-4" strokeWidth={1.75} aria-hidden />
              <span className="flex-1">{item.label}</span>
              {item.badge === "queue" && !!queue.data?.length && (
                <span className="text-xs tabular text-muted-foreground" aria-label={`${queue.data.length} waiting`}>
                  {queue.data.length}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto border-t border-sidebar-border px-4 py-3 text-xs">
        <div className="truncate" title="analyst@example.test">analyst@example.test</div>
        <div className="text-muted-foreground">Local analyst</div>
      </div>
    </aside>
  );
}
