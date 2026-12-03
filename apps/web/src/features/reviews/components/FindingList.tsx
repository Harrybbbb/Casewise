import type { Finding } from "@reviewer/contracts";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { fieldLabel } from "../fields";
import { SEVERITY } from "../presentation";

export const findingAnchor = (id: string) => `finding-${id.replace(/[^\w]+/g, "-")}`;

export function FindingList({ findings, labels, onEvidence }: {
  findings: Finding[];
  labels: Record<string, string>;
  onEvidence?: (path: string) => void;
}) {
  if (findings.length === 0) return <p className="text-[13px] text-muted-foreground">No findings.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {findings.map((f) => (
        <li key={f.id} id={findingAnchor(f.id)} className="scroll-mt-24 text-[13px]">
          <div className="flex items-center gap-2">
            <StatusBadge p={SEVERITY[f.severity]} />
            <span className="font-medium">{f.title}</span>
            <span className="font-mono text-xs text-muted-foreground">{labels[f.id]}</span>
          </div>
          <p className="mt-0.5 text-muted-foreground">{f.detail}</p>
          <ul className="mt-1 flex flex-col gap-0.5">
            {f.evidence.map((ev, i) => (
              <li key={i} className="text-xs">
                {onEvidence ? (
                  <button
                    type="button"
                    onClick={() => onEvidence(ev.path)}
                    className="font-medium text-info underline-offset-2 hover:underline"
                    title="Show this field in the case snapshot"
                  >
                    {fieldLabel(ev.path)}
                  </button>
                ) : (
                  <span className="font-medium">{fieldLabel(ev.path)}</span>
                )}
                <span className="text-muted-foreground">: </span>
                <span className="text-foreground">{ev.observed}</span>
                {ev.expected && <span className="text-muted-foreground"> · expected {ev.expected}</span>}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
