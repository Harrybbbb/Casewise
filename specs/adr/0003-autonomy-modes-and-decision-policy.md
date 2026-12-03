# ADR 0003: Autonomy modes and the decision policy

Status: accepted

## Context
The brief requires a separation between AI recommendations and actions, and two autonomy modes.

## Decision
- `evaluatePolicy()` is a pure function (policy-v1) with six recorded checks. It can only authorise `APPROVE`, only in
  `HUMAN_REVIEW_ON_EXCEPTION`, and only when every check passes.
- The supervisor hands an `AUTO_EXECUTE` outcome to an `ActionExecutor`; in the API that is `DecisionsService`, the only
  code that writes a `Decision`. Humans use the same service with a rationale and override acknowledgement.
- Decisions take a row lock on the review and go through the shared state machine, so a second decision returns `409`.
- `AUTONOMY_ENABLED` is an instant kill switch; the policy version is stored on reviews and decisions.

## Consequences
Rejections always go to a person in v1. Raising autonomy (see README §13) is a policy-version change with evidence, not
an agent change.
