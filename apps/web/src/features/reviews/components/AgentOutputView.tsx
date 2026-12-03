import { Check, Minus, X } from "lucide-react";
import type {
  AgentId,
  DocumentCompletenessOutput,
  IdentityConsistencyOutput,
  RecommendationOutput,
  RiskIndicatorOutput,
} from "@reviewer/contracts";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { cn } from "@/lib/utils";
import { type Tone, TONE_CLASSES, VERDICT } from "../presentation";
import { ConfidenceMeter } from "./ConfidenceMeter";
import { FindingList, findingAnchor } from "./FindingList";

const FIELD_LABEL = { fullName: "Name", dateOfBirth: "Date of birth", address: "Address" } as const;
const MATCH: Record<string, { label: string; tone: Tone }> = {
  MATCH: { label: "Match", tone: "approve" },
  VARIANT: { label: "Variant", tone: "neutral" },
  MISMATCH: { label: "Mismatch", tone: "reject" },
  NOT_AVAILABLE: { label: "Not available", tone: "neutral" },
};
const RISK_LEVEL: Record<string, { label: string; tone: Tone }> = {
  LOW: { label: "Low risk", tone: "approve" },
  MEDIUM: { label: "Medium risk", tone: "refer" },
  HIGH: { label: "High risk", tone: "reject" },
  PROHIBITED: { label: "Prohibited", tone: "reject" },
};

function Pill({ label, tone }: { label: string; tone: Tone }) {
  return <span className={cn("inline-flex h-5 items-center rounded-sm border px-1.5 text-xs font-medium", TONE_CLASSES[tone].badge)}>{label}</span>;
}

function SubHeading({ children }: { children: React.ReactNode }) {
  return <h4 className="mb-2 text-xs font-medium text-muted-foreground">{children}</h4>;
}

/** What an agent produced, as a person would read it. The raw JSON stays available elsewhere. */
export function AgentOutputView({ agentId, output, labels = {}, onEvidence }: {
  agentId: AgentId;
  output: unknown;
  labels?: Record<string, string>;
  onEvidence?: (path: string) => void;
}) {
  if (!output || typeof output !== "object") return <p className="text-[13px] text-muted-foreground">No output.</p>;

  if (agentId === "document-completeness") {
    const o = output as DocumentCompletenessOutput;
    return (
      <div className="flex flex-col gap-4">
        <div>
          <SubHeading>Required documents</SubHeading>
          <ul className="flex flex-col divide-y rounded-md border">
            {o.required.map((r) => (
              <li key={r.requirement} className="flex items-center gap-2.5 px-3 py-2 text-[13px]">
                {r.satisfiedBy ? (
                  <Check className={cn("size-4 shrink-0", TONE_CLASSES.approve.text)} strokeWidth={2} aria-label="Satisfied" />
                ) : (
                  <X className={cn("size-4 shrink-0", TONE_CLASSES.reject.text)} strokeWidth={2} aria-label="Not satisfied" />
                )}
                <span className="flex-1">{r.requirement}</span>
                <span className="text-xs text-muted-foreground">{r.satisfiedBy ? `Provided by ${r.satisfiedBy.replace("doc_", "document ")}` : "Missing or unusable"}</span>
              </li>
            ))}
          </ul>
        </div>
        <Findings findings={o.findings} labels={labels} onEvidence={onEvidence} />
      </div>
    );
  }

  if (agentId === "identity-consistency") {
    const o = output as IdentityConsistencyOutput;
    return (
      <div className="flex flex-col gap-4">
        <div>
          <SubHeading>Form compared with documents</SubHeading>
          {o.comparisons.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Nothing to compare.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Detail</th>
                    <th className="px-3 py-2 font-medium">On the form</th>
                    <th className="px-3 py-2 font-medium">On the document</th>
                    <th className="px-3 py-2 font-medium">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {o.comparisons.map((c, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 text-muted-foreground">
                        {FIELD_LABEL[c.field]} <span className="text-xs">({c.documentId.replace("doc_", "document ")})</span>
                      </td>
                      <td className="px-3 py-2">{c.formValue || <span className="text-muted-foreground italic">Not provided</span>}</td>
                      <td className="px-3 py-2">{c.documentValue}</td>
                      <td className="px-3 py-2"><Pill {...MATCH[c.result]!} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <Findings findings={o.findings} labels={labels} onEvidence={onEvidence} />
      </div>
    );
  }

  if (agentId === "risk-indicator") {
    const o = output as RiskIndicatorOutput;
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
          <span className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Risk level</span>
            <Pill {...RISK_LEVEL[o.riskLevel]!} />
          </span>
          <span className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Screened against sanctions and PEP lists</span>
            {o.screenedNames.join(", ")}
          </span>
        </div>
        <Findings findings={o.findings} labels={labels} onEvidence={onEvidence} />
      </div>
    );
  }

  return <RecommendationView rec={output as RecommendationOutput} labels={labels} />;
}

export function RecommendationView({ rec, labels = {} }: { rec: Partial<RecommendationOutput>; labels?: Record<string, string> }) {
  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <div className="flex flex-wrap items-center gap-3">
        {rec.verdict && <StatusBadge p={VERDICT[rec.verdict]} />}
        {typeof rec.confidence === "number" && <ConfidenceMeter value={rec.confidence} />}
      </div>
      <dl className="grid grid-cols-[140px_minmax(0,1fr)] gap-x-3 gap-y-1.5">
        {rec.ruleFloor && (
          <>
            <dt className="text-xs text-muted-foreground">Rules allowed at most</dt>
            <dd>{VERDICT[rec.ruleFloor].label}</dd>
          </>
        )}
        {rec.llmVerdict && (
          <>
            <dt className="text-xs text-muted-foreground">Model suggested</dt>
            <dd>
              {VERDICT[rec.llmVerdict].label}
              {rec.verdict && rec.llmVerdict !== rec.verdict && (
                <span className={cn("ml-2 text-xs", TONE_CLASSES.refer.text)}>raised to {VERDICT[rec.verdict].label.toLowerCase()} by the rules</span>
              )}
            </dd>
          </>
        )}
        {!!rec.inputsMissing?.length && (
          <>
            <dt className="text-xs text-muted-foreground">Made without</dt>
            <dd>{rec.inputsMissing.join(", ")}</dd>
          </>
        )}
      </dl>
      {rec.degraded && <p className={cn("text-xs", TONE_CLASSES.refer.text)}>Templated explanation: the model&apos;s answer did not pass validation.</p>}
      {rec.summary && <p className="leading-6">{rec.summary}</p>}
      {!!rec.reasons?.length && (
        <ol className="flex list-decimal flex-col gap-1 pl-5">
          {rec.reasons.map((r, i) => (
            <li key={i}>
              {r.text}{" "}
              {r.findingIds.map((id) => (
                <a key={id} href={`#${findingAnchor(id)}`} className="ml-0.5 rounded-sm bg-info-subtle px-1 font-mono text-xs text-info">
                  {labels[id] ?? "finding"}
                </a>
              ))}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Findings({ findings, labels, onEvidence }: { findings: RiskIndicatorOutput["findings"]; labels: Record<string, string>; onEvidence?: (p: string) => void }) {
  return (
    <div>
      <SubHeading>Findings</SubHeading>
      {findings.length === 0 ? (
        <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <Minus className="size-3.5" aria-hidden /> Nothing found.
        </p>
      ) : (
        <FindingList findings={findings} labels={labels} onEvidence={onEvidence} />
      )}
    </div>
  );
}
