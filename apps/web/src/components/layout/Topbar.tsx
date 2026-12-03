import { NAV } from "./nav";
import Link from "next/link";

export function Topbar() {
  return (
    <header className="sticky top-0 z-20 flex h-12 items-center gap-4 border-b bg-background px-6">
      <nav className="flex gap-3 text-[13px] md:hidden" aria-label="Main (compact)">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className="text-muted-foreground hover:text-foreground">
            {n.label}
          </Link>
        ))}
      </nav>
      <span className="ml-auto inline-flex h-5 items-center rounded-sm border border-border bg-muted px-1.5 text-xs font-medium text-muted-foreground">
        Synthetic data
      </span>
    </header>
  );
}
