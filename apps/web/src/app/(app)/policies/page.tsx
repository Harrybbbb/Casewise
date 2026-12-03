"use client";
import { Section } from "@/components/data-display/Section";
import { KeyValueGrid } from "@/components/data-display/KeyValueGrid";
import { ErrorState } from "@/components/feedback/ErrorState";
import { PageHeader } from "@/components/layout/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAppConfig } from "@/features/reviews/api/queries";
import { MODE_LABEL } from "@/lib/formatting/labels";

const LEVELS = [
  ["L0", "Shadow", "Agents run; nothing is shown to the decision-maker until they decide.", "Baseline agreement rate"],
  ["L1", "Human approval required", "Built. Every recommendation waits for a person.", "—"],
  ["L2", "Review on exception", "Built. Clean, high-confidence approvals are executed by policy.", "≥ N reviewed cases, ≥ 98% human agreement on clean approvals, zero false approvals on seeded edge cases"],
  ["L3", "Auto-decide low-risk refers", "For example, a stale proof of address automatically requests a new document.", "Same evidence, per finding code"],
  ["L4", "Auto-reject clear prohibitions", "A sanctions match is rejected automatically, with mandatory post-hoc review.", "Regulator and policy sign-off"],
];

export default function PoliciesPage() {
  const cfg = useAppConfig();
  if (cfg.error) return <ErrorState error={cfg.error} onRetry={() => cfg.refetch()} what="Policies" />;
  const c = cfg.data;
  return (
    <>
      <PageHeader title="Policies" meta="Read-only. Policy versions change through code review." />
      <div className="flex max-w-3xl flex-col gap-8">
        <Section title="Autonomy modes">
          <div className="flex flex-col gap-3 text-sm leading-6">
            <p><span className="font-medium">{MODE_LABEL.HUMAN_APPROVAL_REQUIRED}.</span> Every recommendation waits for an analyst to approve, reject or refer it further, with a written rationale. The policy is still evaluated and recorded, but its mode check fails by definition.</p>
            <p><span className="font-medium">{MODE_LABEL.HUMAN_REVIEW_ON_EXCEPTION}.</span> When every policy check passes, the approval is executed by the policy and the review closes. Anything else (a refer, a reject, a failed or degraded agent, low confidence, a medium or higher finding) waits for a person. Rejections always go to a person in v1.</p>
          </div>
        </Section>
        <Section title="Current settings">
          {!c ? <Skeleton className="h-24 w-full" /> : (
            <KeyValueGrid
              items={[
                { label: "Policy version", value: c.policyVersion, mono: true },
                { label: "Default mode", value: MODE_LABEL[c.defaultAutonomyMode] },
                { label: "Kill switch", value: c.autonomyEnabled ? "Automation on" : "Automation off" },
                { label: "Minimum confidence", value: c.autoApproveMinConfidence.toFixed(2), mono: true },
                { label: "Model provider", value: c.llmProvider, mono: true },
                { label: "Model circuit", value: c.llmCircuitOpen ? "Open: model calls paused after repeated failures" : "Closed (healthy)" },
                { label: "Fault injection", value: c.faultInjection ? "Allowed (development)" : "Off" },
              ]}
            />
          )}
        </Section>
        <Section title="policy-v1 checks" description="All must pass for an automatic approval.">
          <Table className="text-[13px]">
            <TableHeader><TableRow>{["Check", "Rule"].map((h) => <TableHead key={h} className="h-9 text-xs text-muted-foreground">{h}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {[
                ["mode", "Mode is human review on exception"],
                ["kill_switch", "AUTONOMY_ENABLED is true"],
                ["all_steps_ok", "Every agent step completed, none degraded"],
                ["verdict_approve", "Recommendation is approve"],
                ["confidence", `Confidence ≥ ${c?.autoApproveMinConfidence.toFixed(2) ?? "0.85"}`],
                ["no_material_findings", "No finding at medium or above"],
              ].map(([id, rule]) => (
                <TableRow key={id} className="h-10"><TableCell className="font-mono text-xs">{id}</TableCell><TableCell>{rule}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
        <Section title="Path to more autonomy">
          <Table className="text-[13px]">
            <TableHeader><TableRow>{["Level", "Name", "Policy change", "Evidence to promote"].map((h) => <TableHead key={h} className="h-9 text-xs text-muted-foreground">{h}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {LEVELS.map(([l, n, p, e]) => (
                <TableRow key={l}>
                  <TableCell className="py-2 align-top font-mono text-xs">{l}</TableCell>
                  <TableCell className="py-2 align-top font-medium whitespace-normal">{n}</TableCell>
                  <TableCell className="py-2 align-top whitespace-normal">{p}</TableCell>
                  <TableCell className="py-2 align-top whitespace-normal text-muted-foreground">{e}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-3 text-[13px] text-muted-foreground">Supporting mechanisms: per-finding-code thresholds in config, sampling of automatic decisions for QA review, drift monitoring on agreement rate, an instant kill switch, and policy versions promoted through code review.</p>
        </Section>
      </div>
    </>
  );
}
