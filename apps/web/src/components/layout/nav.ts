import { FolderOpen, Gavel, type LucideIcon, ScrollText, UserRound } from "lucide-react";

export const NAV: { href: string; label: string; icon: LucideIcon; badge?: "queue" }[] = [
  { href: "/cases", label: "Cases", icon: FolderOpen },
  { href: "/queue", label: "Review queue", icon: UserRound, badge: "queue" },
  { href: "/audit", label: "Audit log", icon: ScrollText },
  { href: "/policies", label: "Policies", icon: Gavel },
];
