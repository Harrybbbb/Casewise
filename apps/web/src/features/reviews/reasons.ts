import type { Tone } from "./presentation";

/** Short, plain labels for failed policy checks (why a review is waiting for a person). */
export const CHECK_REASON: Record<string, { label: string; tone: Tone } | null> = {
  mode: { label: "Approval mode", tone: "neutral" },
  kill_switch: { label: "Automation off", tone: "neutral" },
  all_steps_ok: { label: "Agent failed or degraded", tone: "reject" },
  verdict_approve: null, // already shown by the recommendation badge
  confidence: { label: "Low confidence", tone: "refer" },
  no_material_findings: { label: "Material findings", tone: "refer" },
};
