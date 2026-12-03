import type { ReactNode } from "react";

export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 border-t py-12 text-sm text-muted-foreground">
      <p>{message}</p>
      {action}
    </div>
  );
}
