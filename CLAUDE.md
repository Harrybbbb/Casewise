# CLAUDE.md
Casewise: multi-agent onboarding case review on synthetic data. `README.md` describes the architecture, workflow,
failure handling and autonomy modes; `specs/adr/` records the decisions. Read `PROGRESS.md` first and keep it current.

Rules that bite
- Never `git push`. Commit locally; the user pushes.
- Contracts live in packages/contracts (zod). Never define a cross-boundary type anywhere else.
- packages/agents must not import Nest or Prisma; IO goes through EventSink and LlmProvider.
- Agents recommend; only decision-policy.ts or DecisionsService may produce a Decision.
- Validate every model output with its zod schema. Invalid output is a failed attempt.
- Never log case contents or provider error bodies. Log ids.
- UI: shadcn components + tokens in globals.css only. Follow specs/adr/0004-design-system.md, including the ban list.
  No gradients, no purple, no sparkle icons, no emoji. Colour only via StatusBadge tones from presentation.ts.
- Synthetic data only: emails @example.test, document numbers SYN-, jurisdictions XA–XZ.
