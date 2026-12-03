import type { AutonomyMode, DecisionAction } from "@reviewer/contracts";

export const MODE_LABEL: Record<AutonomyMode, string> = {
  HUMAN_APPROVAL_REQUIRED: "Human approval required",
  HUMAN_REVIEW_ON_EXCEPTION: "Human review on exception",
};

export const CUSTOMER_TYPE_LABEL = { INDIVIDUAL: "Individual", BUSINESS: "Business" } as const;

export const PRODUCT_LABEL: Record<string, string> = {
  CURRENT_ACCOUNT: "Current account",
  BUSINESS_ACCOUNT: "Business account",
  SAVINGS: "Savings",
};

export const ACTION_LABEL: Record<DecisionAction, string> = {
  APPROVE: "Approve",
  REJECT: "Reject",
  REFER_FURTHER: "Refer further",
};

export function humanise(value: string): string {
  const s = value.toLowerCase().replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function actorLabel(actor: string): string {
  if (actor.startsWith("user:")) return actor.slice(5);
  return actor;
}
