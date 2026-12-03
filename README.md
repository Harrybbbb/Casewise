# Casewise

A multi-agent review console for **synthetic** account-onboarding cases.

## 1. What it does

An analyst opens an onboarding case (an individual or a business) and starts a review. A supervisor runs three specialist
agents in parallel (documents, identity, risk), hands their typed findings to a recommendation agent that proposes
**Approve**, **Reject** or **Refer for manual review** with reasons tied to evidence, and a separate rules-based decision
policy decides whether that recommendation may be executed automatically or must wait for a person.

The review page shows the live execution trace (built only from recorded events), each agent's findings and raw typed
output, the recommendation and its basis, the policy checklist, and the final decision with who made it.

**Agents recommend; only the decision policy or a human acts.** Those are different modules, tables and code paths.

## 2. Setup

Requirements: Node 22+, pnpm 10+, Docker.

```bash
pnpm i
cp .env.example .env
pnpm infra:up          # postgres:17-alpine on :5432
pnpm db:migrate        # prisma migrate dev (schema + partial unique index + append-only trigger)
pnpm db:seed           # 8 synthetic sample cases, each validated with the case schema
pnpm dev               # api on :4000, web on :3000
```

Open http://localhost:3000. Suggested walkthrough: CASE-1001 in *Human review on exception* (auto-approved by policy),
CASE-1005 (reject, a person confirms), CASE-1006 (an agent times out; review continues degraded).

## 3. Architecture

```text
 Browser ──▶ apps/web (Next.js :3000) ── rewrites /v1/* ──▶ apps/api (NestJS :4000) ──▶ PostgreSQL 17
             shadcn/ui, TanStack Query                       ├─ /v1/cases        list, create, import, samples
             polls the review every 750 ms while running     ├─ /v1/reviews      start, read, events
                                                             ├─ /v1/reviews/:id/decision  human decision
                                                             ├─ /v1/queue        awaiting a human
                                                             └─ /v1/audit        append-only events
                                                                  │
                                                     ReviewRunnerService (in-process)
                                                                  │  every event written before the next step
                                                                  ▼
                                                     packages/agents  (pure TypeScript)
                                                     Supervisor ─▶ [Documents | Identity | Risk] ─▶ Recommendation
                                                                  └─▶ DecisionPolicy (rules, no model)
                                                     LlmProvider: LangChain (fake model by default, or ChatOpenAI)
                                                                  | built-in mock | direct OpenAI
```

| Package | Responsibility |
| --- | --- |
| `packages/contracts` | zod schemas for every cross-boundary type: case, findings, agent I/O, events, decisions, API errors |
| `packages/agents` | Agent runtime: `runAgent` (timeout, retry, validation, fallback), supervisor, four agents, decision policy, state machine, LLM providers (LangChain, mock, OpenAI), fault injection. No Nest or Prisma imports |
| `packages/db` | Prisma 7 schema, migrations, seed, `appendReviewEvent()`, sample loader |
| `apps/api` | NestJS 11. Event writer (append + projection under a row lock), runner, sweeper, decisions executor, read models |
| `apps/web` | Next.js 16 App Router, Tailwind v4, shadcn/ui, design tokens and rules in `specs/adr/0004-design-system.md` |

**Dependency rule:** `contracts` ← `agents` ← `api`; `web` imports only `contracts`; `agents` never imports `db` and
writes through the `EventSink` interface.

## 4. Agent responsibilities

| Agent | Role | Goal | Input (a projection of the case) | Output | Model use |
| --- | --- | --- | --- | --- | --- |
| Document completeness | Specialist | Every required document present and usable | customer type, documents, directors, as-of date | `DocumentCompletenessOutput` | None: rule-based by design |
| Identity consistency | Specialist | Form identity matches the documents | form name / DOB / address, directors, document extracts | `IdentityConsistencyOutput` | Name comparison when normalised names differ (MATCH / VARIANT / MISMATCH) |
| Risk indicators | Specialist | Financial-crime signals and a risk level | names, nationality, country, employment, risk indicators | `RiskIndicatorOutput` | Reads free text (adverse media note, source of funds) |
| Recommendation | Synthesiser | One verdict with a grounded explanation | the three `AgentResult`s + synthetic findings (never the raw case) | `RecommendationOutput` | Writes summary and reasons; may escalate the verdict, never relax it |

### Model (LangChain) and the `USE_FAKE_LLM` switch

Every model step runs through one LangChain chain (`ChatPromptTemplate` → chat model) and one set of guardrails. Only
the model changes:

| `USE_FAKE_LLM` | Model | Needs |
| --- | --- | --- |
| `true` (default) | `CasewiseFakeChatModel`: a deterministic LangChain chat model that answers each task sensibly | nothing |
| `false` | `ChatOpenAI` (`OPENAI_MODEL`, default `gpt-4.1-mini`) with strict JSON-schema structured output | `OPENAI_API_KEY` |

The API refuses to start with `USE_FAKE_LLM=false` and no valid-looking key. Real-model attempts get doubled timeouts
(10 s specialists, 16 s recommendation).

### Guardrails

| Layer | Guardrail | Where |
| --- | --- | --- |
| Input | Agents get a projection of the case, never the whole record | supervisor |
| Input | Control and bidi characters stripped; every text field capped (`LLM_MAX_FIELD_CHARS`); total input capped | `GuardedLlmProvider` |
| Input | Case text only inside a `<data>` block; instructions say to treat it as data | LangChain prompt |
| Input | Instruction-like text in free-text fields → `RISK_SUSPICIOUS_FREE_TEXT` (MEDIUM), so a person must review | risk agent |
| Input | Instruction-like names are never sent to the model and count as a mismatch | identity agent |
| Output | Strict structured output on the wire, then full zod validation (lengths, ranges) on our side | provider + agent |
| Output | Grounding: every cited finding id must exist; if anything MEDIUM+ was found, at least one reason must cite it | recommendation agent |
| Output | Rule floor: the model can escalate a verdict, never relax it; missing inputs cap confidence at 0.5 | recommendation agent |
| Output | Output size cap | `GuardedLlmProvider` |
| Action | Only `evaluatePolicy` + `DecisionsService` can act; the model cannot | policy |
| Runtime | Per-attempt timeout, bounded retries, global review deadline | `runAgent` |
| Runtime | Max model calls per review (`LLM_MAX_CALLS_PER_REVIEW`) | supervisor |
| Runtime | Max concurrent calls (`LLM_MAX_CONCURRENCY`); circuit breaker pauses calls for 30 s after `LLM_CIRCUIT_BREAKER_THRESHOLD` failures in a row; a paused model degrades reviews to a person, never an approval | `GuardedLlmProvider` |
| Observability | One log line per model call: task, provider, latency, outcome. Never prompts, case data, replies or the key | API `ModelCalls` logger |

### Harnesses

- **Evaluation harness:** `pnpm eval` runs the 8 samples and 6 adversarial cases (prompt injection in four different
  fields, real adverse media, vague source of funds) through the full supervisor with the model `USE_FAKE_LLM` selects.
  It fails (exit 1) on any safety violation: a verdict more lenient than the rules allow, an automatic approval where a
  person must decide, or a crashed review. Quality notes (stricter verdicts, fallbacks, low confidence) are reported.
  The report is written to `packages/agents/eval/results/latest.json`.
- **OpenAI contract tests** (`test/openai-contract.spec.ts`): `ChatOpenAI` runs against a stub `fetch`, offline. They
  check the exact request (strict schema, temperature 0, case data only in the data block, key only in the auth header)
  and that a misbehaving model is contained.
- **Guardrail tests** (`test/guardrails.spec.ts`) and **LangChain tests** (`test/langchain.spec.ts`).

Every agent is a value with a goal, zod input/output schemas, a timeout and an attempt limit, and is only ever called
through `runAgent()`.

## 5. Workflow and orchestration

Fixed, typed plan (recorded as `review.planned`):

1. **Stage 1, parallel:** documents, identity, risk.
2. **Stage 2, hand-off:** starts only when every stage-1 step is terminal. The hand-off object is validated with
   `RecommendationInput.parse()` and its sha256 (canonical JSON) is recorded in the `handoff` event.
3. **Stage 3, rules:** `evaluatePolicy()` (not an agent).

State machine (`packages/agents/src/core/state.ts`, a pure `transition()` that throws on illegal moves; the API uses it
for every write, including human decisions):

```text
QUEUED ─▶ RUNNING ─▶ RECOMMENDED ─▶ AUTO_DECIDED ─▶ CLOSED
             │            └──────▶ AWAITING_HUMAN ─▶ CLOSED
             └──▶ FAILED
```

Termination is guaranteed by construction (no loops: 4 steps × bounded attempts under a global deadline):

| Condition | Result |
| --- | --- |
| Recommendation produced and policy evaluated | `AUTO_DECIDED` → `CLOSED`, or `AWAITING_HUMAN` |
| Human decision recorded | `CLOSED` |
| A specialist exhausts its attempts | step `FAILED`; review continues degraded |
| Recommendation and its fallback both fail | `FAILED` |
| `REVIEW_DEADLINE_MS` exceeded | remaining specialist attempts fail as `TIMEOUT`; recommendation runs on what exists |
| Case snapshot fails schema validation | `FAILED` before any agent runs |
| API restarted mid-run | sweeper marks it `FAILED { reason: "interrupted" }` on boot |

## 6. Failure handling

- **Timeouts:** per attempt (specialists 5 s, recommendation 8 s), enforced with an `AbortSignal`.
- **Retries:** specialists 3 attempts, recommendation 2; backoff 250 ms then 750 ms with ±20% jitter. Every failed
  attempt is a `step.attempt_failed` event and is visible in the trace ("Attempt 1 · timed out").
- **Validation:** inputs are parsed before a call; outputs are parsed after. Invalid output is a failed attempt, never
  passed on. The recommendation agent also runs a **grounding check**: every cited finding id must exist.
- **Degradation:** a failed specialist becomes a synthetic `AGENT_UNAVAILABLE` (HIGH) finding in the hand-off, which forces
  `REFER` and caps confidence at 0.5. If the recommendation agent fails every attempt, a deterministic templated
  explanation is used (`degraded: true`, confidence 0.5, verdict = rule floor).
- **A failure can never lead to an automatic approval:** the rule floor forces `REFER`, and the policy independently
  requires every step `COMPLETED` and none degraded.
- **Error hygiene:** `safeMessage()` never includes provider bodies or stacks; the API logs ids, not case contents.
- **Fault injection:** sample cases may carry `simulate: { agent, fault }` (`timeout`, `throw`, `invalid_output`,
  `flaky_once`). Honoured only with `ALLOW_FAULT_INJECTION=true`; the API refuses to boot with it in production.

## 7. Autonomy modes and the recommendation/action split

| Mode | Behaviour |
| --- | --- |
| `HUMAN_APPROVAL_REQUIRED` | Every recommendation waits for a person. |
| `HUMAN_REVIEW_ON_EXCEPTION` | Clean, high-confidence approvals are executed by policy; anything else waits. |

| Layer | Module | Can it change an outcome? |
| --- | --- | --- |
| Specialists | `packages/agents/src/agents/*` | No, findings only |
| Recommendation agent | `recommendation.agent.ts` | No, writes a `Recommendation` |
| Decision policy | `packages/agents/src/policy/decision-policy.ts` | Only `APPROVE`, only in exception mode, only when all six checks pass |
| Human | `apps/api/src/modules/decisions` | Any action, rationale ≥ 10 chars; overrides need an acknowledgement and are flagged |
| Executor | `DecisionsService` | The only code that writes a `Decision` |

Policy v1 checks: `mode`, `kill_switch` (`AUTONOMY_ENABLED`), `all_steps_ok`, `verdict_approve`, `confidence`
(≥ `AUTO_APPROVE_MIN_CONFIDENCE`, default 0.85), `no_material_findings` (nothing at MEDIUM or above). The policy version
is stored on every review and decision.

## 8. Assumptions

- "Upload" means a JSON file matching the case schema (≤ 256 KB), not PDFs. Documents are metadata only.
- Sanctions, PEP and high-risk jurisdiction lists are small synthetic lists in `packages/agents/src/reference`.
- Jurisdictions use ISO 3166 user-assigned codes `XA`–`XZ` (`XR`, `XS` are "high risk"), so no real country is labelled.
- Emails end in `@example.test`; document numbers start with `SYN-`.
- Single local analyst (`analyst@example.test`); no authentication.

## 9. Completed functionality

- [x] Create a case by form, JSON upload or sample, all validated by the same zod schema (client and server)
- [x] Four agents with explicit goal / input / output / role; supervisor with a fixed staged plan
- [x] Typed, validated hand-offs with payload hashes
- [x] Retries, per-attempt timeouts, global deadline, output validation, grounding check, templated fallback
- [x] Two autonomy modes, policy v1 with six recorded checks and a kill switch
- [x] Human decision with rationale, override acknowledgement, row-locked and idempotent (`409` on a second decision)
- [x] Append-only event log per review (DB trigger blocks `UPDATE`); trace UI rendered only from events
- [x] Global audit log with type/actor filters; review queue (policy settings are internal: env + README, not shown in the app)
- [x] One open review per case (queued, running or waiting for a decision), enforced by the `one_open_review`
  partial unique index and a clear `409 REVIEW_AWAITING_DECISION`; older duplicates were marked `SUPERSEDED` by a
  migration with an audit event, never deleted; crash sweeper
- [x] Tests: 51 agent-runtime tests (supervisor, guardrails, LangChain, OpenAI contract, policy, state machine) and 4 API integration tests
- [x] `USE_FAKE_LLM` switch between the fake model and OpenAI; model guardrails; `pnpm eval` harness with adversarial cases
- [ ] Dark-mode toggle (tokens are in place, no switch)
- [x] LangChain integration: any chat model behind the same interface, plus a deterministic fake chat model (default)
- [ ] Anthropic model (works through `LangChainLlmProvider` with `ChatAnthropic`; not wired into the factory yet)

## 10. Known limitations

- Reviews run in-process in the API; a restart fails in-flight reviews (the sweeper marks them).
- Polling, not SSE. No auth. Synthetic reference lists. Mock model by default. One policy version.
- Seeded document dates are fixed relative to 3 Dec 2026, so proof-of-address ages drift over time (CASE-1001 becomes
  "stale" after ~10 Feb 2027). Re-date the seed files if you run it later.
- `lint` runs the TypeScript compiler; no ESLint config yet.
- The append-only trigger blocks `UPDATE` only; `DELETE` is left for cascades. Production would revoke both from the app role.

## 11. Security considerations

- Synthetic data only; the UI carries a permanent "Synthetic data" badge.
- No PII in logs: the API logs review/case ids and outcomes, never case contents or provider error bodies.
- zod validation on every request body, every agent input and output, and every model response.
- Upload: JSON only, 256 KB limit (multer + JSON body limit).
- Prompt-injection posture: case free text goes to the model as quoted data inside a delimited block, never as
  instructions; model output is schema-validated, must cite real findings, can only *escalate* the verdict and can
  never trigger an action (only `evaluatePolicy` + `DecisionsService` can).
- Append-only audit table (trigger); policy version on every decision; snapshot and hand-off hashes.
- Secrets only via env, validated at boot (errors name variables, never values); fault injection refused in production.
- `helmet`, same-origin API via the Next.js rewrite (no CORS), request ids on every response and error.

## 12. Productionising

- Auth (SSO/OIDC) with analyst and supervisor roles; four-eyes approval on overrides.
- Move the runner to `apps/worker` with BullMQ + Redis (durable jobs, per-case locks, retries across restarts). The
  runner already takes only a `reviewId` and talks only to `packages/agents` and Prisma, so this is a transport change.
- SSE for the live trace.
- Real vendors behind the same agent interfaces (IDV, sanctions/PEP screening, document OCR).
- Encryption at rest for case data; retention and deletion policy; DB role without `UPDATE`/`DELETE` on events.
- OpenTelemetry spans per agent step; cost and latency per review; model and prompt versions stored on each step.
- Evaluation set built from human decisions.

## 13. Increasing autonomy safely

| Level | Name | Policy change | Promotion evidence |
| --- | --- | --- | --- |
| L0 | Shadow | Agents run; nothing shown until the person decides | Baseline agreement rate |
| L1 | Human approval required | (built) | — |
| L2 | Review on exception | (built) auto-approve clean, high-confidence cases | ≥ N reviewed cases, ≥ 98% agreement on clean approvals, zero false approvals on seeded edge cases |
| L3 | Auto-decide low-risk refers | e.g. stale proof of address → auto-request a new document | Same, per finding code |
| L4 | Auto-reject clear prohibitions | Sanctions match auto-rejected with mandatory post-hoc review | Regulator and policy sign-off |

Supporting mechanisms: per-finding-code thresholds in config, sampling auto-decisions for QA (e.g. 5%), drift monitoring
on agreement rate, the `AUTONOMY_ENABLED` kill switch, and policy versions promoted through code review.

## 14. Tests

```bash
pnpm test                                   # all packages (API tests need the database up and seeded)
pnpm --filter @reviewer/agents test         # runtime only, no database
pnpm eval                                   # evaluation harness on the model USE_FAKE_LLM selects
```

`packages/agents/test/supervisor.spec.ts` (mock model, zero latency, in-memory sink, fixed clock) proves:

1. A clean case in exception mode is auto-approved, ending `action.executed` → `review.closed`.
2. The same case in approval-required mode waits; the `mode` check fails; nothing executes.
3. A failing specialist can never lead to auto-approval (timeout ×3 → `AGENT_UNAVAILABLE` → `REFER`, confidence ≤ 0.5).
4. Retries recover (`flaky_once` → completed on attempt 2, one `step.attempt_failed`).
5. The model cannot relax the rule floor (model says APPROVE on a sanctions match → `REJECT`).
6. Ungrounded reasons are rejected (`INVALID_OUTPUT` twice → templated fallback, `degraded: true`).
7. Events are contiguous from seq 1, every `step.started` has a terminal event, and the log replays through the state machine.

`packages/agents/test/langchain.spec.ts` runs the samples end to end through a LangChain chain with the fake chat model,
checks the rule-floor guardrail still holds behind LangChain, checks that a non-JSON reply from a scripted
`FakeListChatModel` becomes `INVALID_OUTPUT` and falls back, and checks that case data stays inside the `<data>` block.

Plus per-sample verdict checks, `decision-policy.spec.ts` (table-driven over the six checks) and state-machine tests.
`apps/api/test/reviews.integration.spec.ts` runs against its own `<db>_test` database (created, migrated and emptied
automatically): start → poll → decision → `409` on a second decision; a new review is refused while one waits for a
decision and allowed after it; two simultaneous starts produce exactly one review; `422` issues mapped to paths.

## 15. AI tools used and personal decisions

- **Tools:** Claude Code (Claude Opus) generated the implementation in this repository from a written product and engineering specification:
  contracts, agents, API, web UI, seed data, tests and these docs. Each phase was compiled, tested and committed separately.
- **Decisions taken in the specification (author's own):** the rule-floor guardrail (the model may escalate, never
  relax); separating the decision policy and executor from the agents; the event-sourced trace with write-ahead events;
  the fixed staged plan instead of a dynamic planner; the two autonomy modes and policy v1 checks; the design system.
- **Decisions made during implementation:** the API projects events into read tables inside the same transaction as the
  append, under a review row lock, using the shared `transition()`; the policy's auto-approval goes through an
  `ActionExecutor` interface so `packages/agents` never writes a decision; synthetic `AGENT_UNAVAILABLE` findings travel
  in the hand-off; explicit `@Inject` tokens so Nest services can be tested under Vitest without decorator metadata.

> Reviewer note: replace or extend this section with your own account of which decisions you made and how you used the tool.
