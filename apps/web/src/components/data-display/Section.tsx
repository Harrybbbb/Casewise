import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Title + optional description + content. Separated by spacing and a top border, never a card. */
export function Section({ title, description, actions, children, className, id }: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn("border-t pt-4", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
