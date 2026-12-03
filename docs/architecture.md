# Architecture (as built)

See README §3–§7 for the diagram, package responsibilities, workflow and autonomy split.

## Write path for a review
1. `POST /v1/cases/:id/reviews` creates the review (QUEUED) with a case snapshot and its hash, and appends
   `review.created` in the same transaction. The partial unique index `one_active_review` rejects a second active review.
2. `ReviewRunnerService` starts `runReview()` without awaiting it.
3. Every event goes through `ReviewEventWriter.emit()`: lock the review row → `transition()` → append the event with the
   next `seq` → project into `agent_steps`, `recommendations` and `reviews` → commit. The next step starts only after.
4. On `AUTO_EXECUTE`, the supervisor calls `DecisionsService.executePolicyAction()`, which writes the `Decision` and appends
   `action.executed` and `review.closed` under the same lock.
5. Otherwise `review.awaiting_human` is appended; the analyst's `POST /decision` does the same as step 4 with
   `decision.recorded`.

## Read path
The web polls `GET /v1/reviews/:id` every 750 ms while the status is QUEUED / RUNNING / RECOMMENDED. The trace is built
client-side from the ordered events only (`features/reviews/trace.ts`).
