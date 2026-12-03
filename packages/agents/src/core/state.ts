import type { ReviewEvent, ReviewStatus } from "@reviewer/contracts";

export class IllegalTransitionError extends Error {
  constructor(from: ReviewStatus, eventType: string) {
    super(`Illegal transition: ${eventType} while review is ${from}`);
    this.name = "IllegalTransitionError";
  }
}

/**
 * The review state machine. Pure: returns the next status, or throws on an illegal transition.
 *
 * QUEUED ─▶ RUNNING ─▶ RECOMMENDED ─▶ AUTO_DECIDED ─▶ CLOSED
 *              │            └──────▶ AWAITING_HUMAN ─▶ CLOSED
 *              │                              └──▶ SUPERSEDED (data repair only)
 *              └──▶ FAILED
 * Events that do not change status return the current status.
 */
export function transition(from: ReviewStatus, eventType: ReviewEvent["type"]): ReviewStatus {
  const illegal = () => {
    throw new IllegalTransitionError(from, eventType);
  };
  switch (eventType) {
    case "review.created":
      return from === "QUEUED" ? "QUEUED" : illegal();
    case "review.planned":
      return from === "QUEUED" ? "RUNNING" : illegal();
    case "step.started":
    case "step.attempt_failed":
    case "step.completed":
    case "step.failed":
    case "handoff":
      return from === "RUNNING" ? "RUNNING" : illegal();
    case "recommendation.produced":
      return from === "RUNNING" ? "RECOMMENDED" : illegal();
    case "policy.evaluated":
      return from === "RECOMMENDED" ? "RECOMMENDED" : illegal();
    case "action.executed":
      return from === "RECOMMENDED" ? "AUTO_DECIDED" : illegal();
    case "review.awaiting_human":
      return from === "RECOMMENDED" ? "AWAITING_HUMAN" : illegal();
    case "decision.recorded":
      return from === "AWAITING_HUMAN" ? "AWAITING_HUMAN" : illegal();
    case "review.closed":
      return from === "AUTO_DECIDED" || from === "AWAITING_HUMAN" ? "CLOSED" : illegal();
    case "review.superseded":
      return from === "RECOMMENDED" || from === "AWAITING_HUMAN" ? "SUPERSEDED" : illegal();
    case "review.failed":
      return from === "QUEUED" || from === "RUNNING" || from === "RECOMMENDED" ? "FAILED" : illegal();
    default:
      return illegal();
  }
}

export const TERMINAL_STATUSES: ReviewStatus[] = ["CLOSED", "FAILED", "SUPERSEDED"];
