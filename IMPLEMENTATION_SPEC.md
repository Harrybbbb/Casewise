# Onboarding Case Reviewer: Product & Engineering Specification

**Monorepo blueprint for a multi-agent onboarding case review application**

**Document status:** Implementation specification (source of truth for the build)
**Time box:** 60-minute monitored session, AI coding tools allowed
**Data:** synthetic only. No real customer or banking information anywhere in the repo.

> How to use this file: put it at the repo root as `IMPLEMENTATION_SPEC.md`. `CLAUDE.md` points here.
> Work phase by phase (§16). A phase is done only when it compiles, its checks run, and it is committed.

---

## Table of contents

1. Product summary
2. Scope, non-goals and assumptions
3. Architecture
4. Repository layout
5. Domain model and synthetic data
6. Agent contracts (typed hand-offs)
7. The agents
8. Supervisor, workflow state and termination
9. Failure, retry and timeout handling
10. Autonomy modes and the decision policy
11. Database schema
12. API
13. Design system
14. Screens
15. Testing
16. Build plan for the 60-minute session
17. README outline, `.env.example`, CLAUDE.md
18. Requirement traceability

---

## 1. Product summary

An operations analyst opens a synthetic onboarding case (an individual or a business applying for an account). They start a
review. A **supervisor** runs three **specialist agents** in parallel, each with one job, then hands their typed findings to a
**recommendation agent** that proposes **Approve**, **Reject** or **Refer for manual review**, with reasons tied to evidence.

A separate, non-AI **decision policy** decides what happens to that recommendation based on the **autonomy mode**:

| Mode                          | What happens                                                                                          |
| ----------------------------- | ----------------------------------------------------------------------------------------------------- |
| `HUMAN_APPROVAL_REQUIRED`     | Every recommendation waits for a person to approve, reject or refer.                                  |
| `HUMAN_REVIEW_ON_EXCEPTION`   | Clean, high-confidence approvals are executed by the policy. Anything else waits for a person.        |

The UI shows the case, the live execution trace, each agent's findings and raw typed output, the recommendation and its
basis, the policy evaluation, and the final decision with who made it.

**The core principle:** agents *recommend*; only the decision policy or a human *acts*. These are different modules,
different tables and different code paths.

---

## 2. Scope, non-goals and assumptions

### In scope

- Create a case (form), upload a case (JSON file), or select a seeded sample case.
- Four agents with explicit goal, input, output and role; a supervisor; a decision policy.
- Two autonomy modes; a human decision step with a required rationale.
- Append-only event log per review (the audit trail) and a global audit view.
- Retry, timeout, schema validation of agent output and graceful degradation.
- Mock LLM provider by default; a real provider behind the same interface.
- One meaningful automated test suite for the workflow.

### Non-goals (state these in the README)

- Real identity verification, OCR, sanctions APIs or document storage. Documents are *metadata* only.
- Authentication and roles. The app runs as a single local analyst (`analyst@example.test`). The design for adding them is in
  §17 (productionising).
- A queue/worker process. Reviews run in-process in the API (see §3 for why and how it moves to a worker).

### Assumptions

- "Upload" means uploading a JSON file matching the case schema, not PDFs.
- Risk lists (sanctions, PEP, high-risk jurisdictions) are small synthetic lists in code.
- Synthetic jurisdictions use the ISO 3166 **user-assigned codes** `XA`–`XZ` (e.g. `XR` = "Synthetic high-risk
  jurisdiction"), so no real country is labelled high-risk.
- All synthetic emails use `example.test`; all document numbers start with `SYN-`.

---

## 3. Architecture

Same shape as DoStack: pnpm + Turborepo, NestJS API, Next.js web, zod contracts and Prisma shared as packages.
The agent runtime is a **pure TypeScript package** (`packages/agents`) with no Nest, HTTP or database imports, so it is
testable in isolation and can move into a worker later without changes.

```text
 Browser ──▶ apps/web (Next.js :3000) ── rewrites /v1/* ──▶ apps/api (NestJS :4000) ──▶ PostgreSQL 17
             shadcn/ui, TanStack Query                       ├─ /v1/cases        CRUD, import, samples
             polls the review while it runs                  ├─ /v1/reviews      start, read, events
                                                             ├─ /v1/reviews/:id/decision  human decision
                                                             ├─ /v1/queue        awaiting a human
                                                             └─ /v1/audit        append-only events
                                                                  │
                                                     ReviewRunnerService (in-process)
                                                                  │  persists every event
                                                                  ▼
                                                     packages/agents  (pure TS)
                                                     Supervisor ─▶ [Documents | Identity | Risk] ─▶ Recommendation
                                                                  └─▶ DecisionPolicy (rules, no LLM)
                                                     LlmProvider: mock (default) | openai | anthropic
```

**Request path for a review**

1. `POST /v1/cases/:caseId/reviews { autonomyMode }` creates a `Review` (status `QUEUED`) with a snapshot of the case,
   returns `202 { reviewId }`.
2. `ReviewRunnerService` starts the supervisor without awaiting it in the request. Each state change is written to
   `review_events` *before* the next step starts (write-ahead), so the trace survives a crash.
3. The web polls `GET /v1/reviews/:id` every 750 ms while the status is not terminal.
4. If the review ends in `AWAITING_HUMAN`, the analyst posts a decision. The API checks the review is still awaiting (row
   lock), writes the `Decision`, appends `decision.recorded`, and closes the review.

**Why in-process instead of a worker:** 60 minutes. The boundary is already a worker boundary: the runner receives a
`reviewId`, loads state from the DB and only talks to `packages/agents` and Prisma. Moving it to `apps/worker` with BullMQ
(as in DoStack) is a transport change, documented in the README.

**Crash recovery:** on API boot, any review in `RUNNING` older than 2 minutes is marked `FAILED` with
`review.failed { reason: "interrupted" }` (a small sweeper, like DoStack's).

---

## 4. Repository layout

Mirrors DoStack. Names in `@reviewer/*`.

```text
onboarding-case-reviewer/
├── .github/workflows/ci.yml          # lint, typecheck, test, build
├── .env.example
├── .node-version                     # 22
├── .prettierrc.json
├── CLAUDE.md                         # short rules for AI tools; points to this spec
├── PROGRESS.md                       # phase checklist, current state, next step
├── IMPLEMENTATION_SPEC.md            # this document
├── README.md
├── package.json                      # turbo scripts
├── pnpm-workspace.yaml               # apps/*, packages/*
├── turbo.json
├── infra/
│   └── compose.yaml                  # postgres:17-alpine only
├── docs/
│   ├── architecture.md               # what exists today (diagram above)
│   ├── security.md
│   └── development.md
├── specs/
│   └── adr/
│       ├── 0001-stack-and-monorepo.md
│       ├── 0002-agent-runtime-and-contracts.md
│       ├── 0003-autonomy-modes-and-decision-policy.md
│       └── 0004-design-system.md
├── apps/
│   ├── api/                          # NestJS 11
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── common/
│   │   │   │   ├── filters/all-exceptions.filter.ts     # ApiError envelope
│   │   │   │   └── pipes/zod-validation.pipe.ts
│   │   │   ├── config/
│   │   │   │   ├── env.schema.ts                        # zod, names vars never values
│   │   │   │   └── config.module.ts
│   │   │   ├── infrastructure/database/
│   │   │   │   ├── database.module.ts
│   │   │   │   └── prisma.service.ts
│   │   │   └── modules/
│   │   │       ├── health/      health.controller.ts, health.service.ts
│   │   │       ├── cases/       cases.controller.ts, cases.service.ts, case-import.ts
│   │   │       ├── reviews/     reviews.controller.ts, reviews.service.ts,
│   │   │       │                review-runner.service.ts, review-sweeper.ts, event-sink.ts
│   │   │       ├── decisions/   decisions.controller.ts, decisions.service.ts
│   │   │       └── audit/       audit.controller.ts, audit.service.ts
│   │   └── test/
│   │       └── reviews.integration.spec.ts
│   └── web/                          # Next.js 16 App Router + Tailwind v4 + shadcn/ui
│       ├── components.json
│       └── src/
│           ├── app/
│           │   ├── layout.tsx, providers.tsx, not-found.tsx
│           │   └── (app)/
│           │       ├── layout.tsx                    # AppShell
│           │       ├── page.tsx                      # redirect → /cases
│           │       ├── cases/page.tsx
│           │       ├── cases/[caseId]/page.tsx
│           │       ├── reviews/[reviewId]/page.tsx
│           │       ├── queue/page.tsx
│           │       ├── audit/page.tsx
│           │       └── policies/page.tsx
│           ├── components/
│           │   ├── ui/                               # shadcn generated; only tokens are customised
│           │   ├── layout/        AppShell, AppSidebar, Topbar, PageHeader, nav.ts
│           │   ├── feedback/      StatusBadge, EmptyState, ErrorState, ConfirmDialog, InlineAlert
│           │   └── data-display/  KeyValueGrid, MonoId, JsonViewer, RelativeTime, Section
│           ├── features/
│           │   ├── cases/     api/queries.ts, components/{CasesTable, CaseHeader, CaseOverview,
│           │   │              NewCaseDialog, CaseForm, CaseUpload, SamplePicker}
│           │   ├── reviews/   api/queries.ts, presentation.ts, components/{StartReviewButton,
│           │   │              TraceTimeline, AgentStepRow, FindingList, RecommendationPanel,
│           │   │              ConfidenceMeter, PolicyChecklist, ReviewHeader}
│           │   ├── decisions/ components/DecisionForm.tsx
│           │   ├── queue/     components/ReviewQueueTable.tsx
│           │   └── audit/     components/AuditLogTable.tsx
│           ├── lib/           api/client.ts, utils.ts (cn), formatting/{time.ts, labels.ts}
│           └── styles/globals.css                    # design tokens (§13)
└── packages/
    ├── config/                       # tsconfig.base.json, eslint config
    ├── contracts/                    # zod schemas shared by api, web, agents
    │   └── src/
    │       ├── case.ts               # OnboardingCase
    │       ├── findings.ts           # Finding, Severity, FindingCode
    │       ├── agents.ts             # AgentId, AgentResult<T>, per-agent outputs
    │       ├── reviews.ts            # Review, ReviewStatus, AutonomyMode, StepStatus
    │       ├── events.ts             # ReviewEvent (discriminated union)
    │       ├── decisions.ts          # Recommendation, Decision, PolicyEvaluation
    │       ├── errors.ts             # ApiError
    │       └── index.ts
    ├── agents/                       # pure TS agent runtime
    │   └── src/
    │       ├── core/
    │       │   ├── agent.ts          # Agent<I, O> interface
    │       │   ├── run-agent.ts      # timeout + retry + output validation
    │       │   ├── supervisor.ts     # orchestration and hand-offs
    │       │   ├── state.ts          # ReviewState + transition()
    │       │   └── event-sink.ts     # interface; API implements with Prisma
    │       ├── agents/
    │       │   ├── document-completeness.agent.ts
    │       │   ├── identity-consistency.agent.ts
    │       │   ├── risk-indicator.agent.ts
    │       │   └── recommendation.agent.ts
    │       ├── policy/
    │       │   └── decision-policy.ts
    │       ├── reference/            # synthetic lists
    │       │   ├── sanctions.ts, pep.ts, jurisdictions.ts, required-documents.ts
    │       ├── llm/
    │       │   ├── provider.ts       # LlmProvider interface (structured output)
    │       │   ├── mock.provider.ts  # deterministic, with simulated latency
    │       │   └── openai.provider.ts
    │       ├── fault-injection.ts    # dev only, behind ALLOW_FAULT_INJECTION
    │       └── index.ts
    │   └── test/
    │       ├── supervisor.spec.ts
    │       └── decision-policy.spec.ts
    └── db/
        ├── prisma.config.ts
        ├── prisma/schema.prisma
        ├── prisma/migrations/
        ├── seed/
        │   ├── seed.ts
        │   └── cases/*.json          # synthetic sample cases (§5.3)
        └── src/index.ts              # PrismaClient export + appendReviewEvent()
```

**Dependency rule:** `contracts` ← `agents` ← `api`. `web` imports only `contracts`. `agents` never imports `db`; it
writes through the `EventSink` interface.

---

## 5. Domain model and synthetic data

### 5.1 Case schema (`packages/contracts/src/case.ts`)

See `packages/contracts/src/case.ts` (implemented verbatim from the original spec). The same schema validates the create
form, the JSON upload and the seed files. One schema, three inputs.

### 5.2 Required documents (`reference/required-documents.ts`)

| Customer type | Required                                                                  | Rules                                          |
| ------------- | ------------------------------------------------------------------------- | ---------------------------------------------- |
| INDIVIDUAL    | one of PASSPORT / NATIONAL_ID / DRIVING_LICENCE; PROOF_OF_ADDRESS         | ID not expired; proof of address ≤ 90 days old |
| BUSINESS      | CERTIFICATE_OF_INCORPORATION; UBO_DECLARATION; one ID per listed director | ID not expired                                 |

### 5.3 Seeded sample cases (`packages/db/seed/cases/`)

| Ref       | Applicant                       | Type       | Designed outcome                         | What it tests                                      |
| --------- | ------------------------------- | ---------- | ---------------------------------------- | -------------------------------------------------- |
| CASE-1001 | Ishita Varma                    | Individual | APPROVE; auto-executed in exception mode | Happy path, autonomy                               |
| CASE-1002 | Tomasz Wierzbicki               | Individual | REFER                                    | Proof of address 140 days old (medium)             |
| CASE-1003 | Rafael Okonkwo-Silva            | Individual | REFER                                    | DOB on passport ≠ DOB on form (high)               |
| CASE-1004 | Mira Castellanos                | Individual | REFER                                    | Self-declared PEP + residence in `XR` (high)       |
| CASE-1005 | Halden Freight Ltd              | Business   | REJECT (human confirms)                  | Director matches synthetic sanctions list (critical) |
| CASE-1006 | Noor Haddad                     | Individual | REFER, agent marked FAILED               | `simulate: identity-consistency / timeout`         |
| CASE-1007 | Ansel Brightwater               | Individual | APPROVE after 1 retry                    | `simulate: risk-indicator / flaky_once`            |
| CASE-1008 | Petra Lindqvist                 | Individual | REFER                                    | `simulate: recommendation / invalid_output` → fallback |

---

## 6. Agent contracts (typed hand-offs)

Everything that crosses an agent boundary is a zod schema in `packages/contracts/src/agents.ts`. The runtime validates
both the **input** before calling an agent and the **output** after. Invalid output is a failed attempt, never passed on.
Findings carry evidence paths (JSON paths into the case snapshot) so the UI can highlight the exact field and every
reason is auditable. Agent results use a common envelope (`agentId`, `status`, `output`, `attempts`, `durationMs`,
`error`). See `packages/contracts/src/{findings,agents}.ts`.

An agent is a value with a goal, schemas, limits and a `run`. The supervisor only ever calls agents through
`runAgent()` (§9).

---

## 7. The agents

Each agent combines **deterministic checks** with an **LLM step** for judgement a rule cannot make well. The LLM always
returns structured output validated against the agent's schema. With `LLM_PROVIDER=mock`, the mock returns deterministic
structured output with 300–900 ms simulated latency so the trace is visible.

- **7.1 Document completeness** — rule-based by design. Missing required → HIGH; expired ID → HIGH; stale proof of
  address → MEDIUM; unreadable → MEDIUM.
- **7.2 Identity consistency** — exact DOB compare; normalised address compare; LLM name comparison (MATCH / VARIANT /
  MISMATCH). Mock: token-set similarity ≥ 0.85 → VARIANT. DOB mismatch → HIGH; name mismatch → HIGH; name variant → LOW;
  address mismatch → MEDIUM.
- **7.3 Risk indicator** — sanctions/PEP screening, jurisdictions `XR`/`XS`, cash-intensive, volume vs income; LLM reads
  adverse media / source of funds. Sanctions → CRITICAL; PEP / jurisdiction → HIGH; others → MEDIUM. Risk level: any
  CRITICAL → PROHIBITED; any HIGH → HIGH; any MEDIUM → MEDIUM; else LOW.
- **7.4 Recommendation** — rule floor (CRITICAL → REJECT; HIGH, failed specialist or MEDIUM → REFER; else APPROVE).
  Guardrails: final verdict = stricter of floor and LLM; every cited finding id must exist (grounding check); confidence
  capped at 0.5 when a specialist failed. Fallback: templated explanation, confidence 0.5, verdict = floor,
  `degraded: true`.

---

## 8. Supervisor, workflow state and termination

Fixed plan: stage 1 (parallel) documents / identity / risk → stage 2 recommendation → stage 3 decision policy.

```text
QUEUED ──▶ RUNNING ──▶ RECOMMENDED ──▶ AUTO_DECIDED ──▶ CLOSED
                │            │
                │            └──────▶ AWAITING_HUMAN ──▶ CLOSED   (after a human decision)
                └──▶ FAILED
```

Hand-offs: stage 2 starts only when every stage-1 step is terminal; the hand-off is validated with
`RecommendationInput.parse()`; each hand-off is an event with a sha256 `payloadHash`.

Termination: recommendation + policy → `AUTO_DECIDED`/`AWAITING_HUMAN`; human decision → `CLOSED`; specialist exhausts
attempts → step FAILED, review continues degraded; recommendation and fallback both fail → `FAILED`; global deadline
(`REVIEW_DEADLINE_MS`) → remaining steps FAILED (TIMEOUT); invalid snapshot → FAILED; interrupted → FAILED.

Events (append-only, per-review `seq`): `review.created`, `review.planned`, `step.started`, `step.attempt_failed`,
`step.completed`, `step.failed`, `handoff`, `recommendation.produced`, `policy.evaluated`, `action.executed`,
`review.awaiting_human`, `decision.recorded`, `review.closed`, `review.failed`.

---

## 9. Failure, retry and timeout handling

| Setting            | Specialists | Recommendation |
| ------------------ | ----------- | -------------- |
| `timeoutMs`        | 5 000       | 8 000          |
| `maxAttempts`      | 3           | 2 (+ fallback) |
| Backoff            | 250 ms, 750 ms, ±20% jitter | same |

- `safeMessage` never includes provider error bodies or secrets.
- A failed specialist produces a synthetic `AGENT_UNAVAILABLE` finding (HIGH).
- A failure can never lead to an automatic approval (rule floor + policy `all_steps_ok`).
- Fault injection only with `ALLOW_FAULT_INJECTION=true`; refused in production.

---

## 10. Autonomy modes and the decision policy

Policy v1 checks: `mode`, `kill_switch`, `all_steps_ok`, `verdict_approve`, `confidence` (≥ 0.85), `no_material_findings`.
All pass → `AUTO_EXECUTE`; any fail → `HUMAN_REQUIRED`.

Human decision: `APPROVE` / `REJECT` / `REFER_FURTHER`, rationale ≥ 10 chars, override needs acknowledgement, second
decision → `409 REVIEW_NOT_AWAITING_DECISION`.

Path to autonomy: L0 shadow → L1 human approval (built) → L2 review on exception (built) → L3 auto-decide low-risk
refers → L4 auto-reject clear prohibitions.

---

## 11–18

Database schema: `packages/db/prisma/schema.prisma`. API: §12 routes under `/v1`. Design system: §13 (IBM Plex, warm
neutrals, ink primary, tone tokens, ban list). Screens: §14. Tests: §15. Build plan: §16. README outline: §17.

> Note: this repository copy of the spec is condensed in §5–§18; the implemented code follows the full original text.
