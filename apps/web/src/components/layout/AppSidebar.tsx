"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useQueue } from "@/features/reviews/api/queries";
import { NAV } from "./nav";

export function AppSidebar() {
  const pathname = usePathname();
  const queue = useQueue();
  const waiting = queue.data?.length ?? 0;
  return (
    <aside className="sticky top-0 hidden h-svh w-[232px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <span aria-hidden className="grid size-6 place-items-center rounded-md bg-primary text-[11px] font-semibold text-primary-foreground">
          C
        </span>
        <span className="text-sm font-semibold tracking-[-0.01em] text-foreground">Casewise</span>
      </div>
      <nav aria-label="Main" className="flex flex-col gap-0.5 px-2 py-2">
        <span className="px-2 pt-1 pb-1.5 text-[11px] font-medium tracking-[0.04em] text-muted-foreground uppercase">Workspace</span>
        {NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex h-8 items-center gap-2 rounded-md px-2 text-[13px] transition-colors duration-[160ms] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-foreground transition-all duration-[220ms] ease-[cubic-bezier(0.2,0,0,1)]",
                  active ? "opacity-100" : "scale-y-0 opacity-0",
                )}
              />
              <Icon className={cn("size-4 transition-colors", active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground")} strokeWidth={1.75} aria-hidden />
              <span className="flex-1">{item.label}</span>
              {item.badge === "queue" && waiting > 0 && (
                <span
                  key={waiting}
                  className="animate-fade-in rounded-sm bg-refer-subtle px-1.5 text-xs font-medium tabular text-refer"
                  aria-label={`${waiting} waiting`}
                >
                  {waiting}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto flex items-center gap-2.5 border-t border-sidebar-border px-4 py-3 text-xs">
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full border bg-background text-[11px] font-medium text-foreground">
          AN
        </span>
        <div className="min-w-0">
          <div className="truncate text-foreground" title="analyst@example.test">analyst@example.test</div>
          <div className="text-muted-foreground">Local analyst</div>
        </div>
      </div>
    </aside>
  );
}
