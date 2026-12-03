import {
  Check,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleX,
  CopyMinus,
  FileCheck2,
  Gavel,
  IdCard,
  Info,
  type LucideIcon,
  OctagonAlert,
  Scale,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  UserRound,
  Workflow,
} from "lucide-react";
import type { AgentId, ReviewStatus, Severity, StepStatus, Verdict } from "@reviewer/contracts";

/**
 * The single place that maps domain values to label, icon and tone.
 * Components never pick colours themselves.
 */
export type Tone = "neutral" | "info" | "approve" | "refer" | "reject";

export interface Presentation {
  label: string;
  icon: LucideIcon | null; // null = status dot
  tone: Tone;
}

export const TONE_CLASSES: Record<Tone, { badge: string; text: string; subtle: string; border: string; dot: string; rule: string }> = {
  neutral: { badge: "bg-muted text-muted-foreground border-border", text: "text-muted-foreground", subtle: "bg-muted", border: "border-border", dot: "bg-muted-foreground", rule: "border-l-border" },
  info: { badge: "bg-info-subtle text-info border-info-border", text: "text-info", subtle: "bg-info-subtle", border: "border-info-border", dot: "bg-info", rule: "border-l-info" },
  approve: { badge: "bg-approve-subtle text-approve border-approve-border", text: "text-approve", subtle: "bg-approve-subtle", border: "border-approve-border", dot: "bg-approve", rule: "border-l-approve" },
  refer: { badge: "bg-refer-subtle text-refer border-refer-border", text: "text-refer", subtle: "bg-refer-subtle", border: "border-refer-border", dot: "bg-refer", rule: "border-l-refer" },
  reject: { badge: "bg-reject-subtle text-reject border-reject-border", text: "text-reject", subtle: "bg-reject-subtle", border: "border-reject-border", dot: "bg-reject", rule: "border-l-reject" },
};

export const VERDICT: Record<Verdict, Presentation> = {
  APPROVE: { label: "Approve", icon: CircleCheck, tone: "approve" },
  REFER: { label: "Refer for manual review", icon: CircleAlert, tone: "refer" },
  REJECT: { label: "Reject", icon: CircleX, tone: "reject" },
};

export const REVIEW_STATUS: Record<ReviewStatus, Presentation> = {
  QUEUED: { label: "Queued", icon: Circle, tone: "neutral" },
  RUNNING: { label: "Running", icon: null, tone: "info" },
  RECOMMENDED: { label: "Recommended", icon: null, tone: "info" },
  AWAITING_HUMAN: { label: "Needs decision", icon: UserRound, tone: "refer" },
  AUTO_DECIDED: { label: "Decided by policy", icon: ShieldCheck, tone: "neutral" },
  CLOSED: { label: "Closed", icon: Check, tone: "neutral" },
  FAILED: { label: "Failed", icon: TriangleAlert, tone: "reject" },
  SUPERSEDED: { label: "Superseded", icon: CopyMinus, tone: "neutral" },
};

export const SEVERITY: Record<Severity, Presentation> = {
  CRITICAL: { label: "Critical", icon: OctagonAlert, tone: "reject" },
  HIGH: { label: "High", icon: TriangleAlert, tone: "reject" },
  MEDIUM: { label: "Medium", icon: CircleAlert, tone: "refer" },
  LOW: { label: "Low", icon: Info, tone: "neutral" },
  INFO: { label: "Info", icon: Info, tone: "neutral" },
};

export const STEP_STATUS: Record<StepStatus, { label: string; tone: Tone; pulse?: boolean }> = {
  PENDING: { label: "Pending", tone: "neutral" },
  RUNNING: { label: "Running", tone: "info", pulse: true },
  COMPLETED: { label: "Completed", tone: "approve" },
  FAILED: { label: "Failed", tone: "reject" },
  SKIPPED: { label: "Skipped", tone: "neutral" },
};

export const AGENT_ICON: Record<AgentId | "decision-policy" | "supervisor", LucideIcon> = {
  "document-completeness": FileCheck2,
  "identity-consistency": IdCard,
  "risk-indicator": ShieldAlert,
  recommendation: Scale,
  "decision-policy": Gavel,
  supervisor: Workflow,
};

export const DECISION_TONE: Record<string, Tone> = { APPROVE: "approve", REJECT: "reject", REFER_FURTHER: "refer" };
