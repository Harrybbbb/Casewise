# CLAUDE.md
Onboarding Case Reviewer. `IMPLEMENTATION_SPEC.md` is the source of truth; read the section for the current phase.
Read `PROGRESS.md` first and update it at the end of each phase.

Rules that bite
- Contracts live in packages/contracts (zod). Never define a cross-boundary type anywhere else.
- packages/agents must not import Nest, Prisma or fetch directly; IO goes through EventSink and LlmProvider.
- Agents recommend; only decision-policy.ts or DecisionsService may produce a Decision.
- Validate every model output with its zod schema. Invalid output is a failed attempt.
- Never log case contents or provider error bodies. Log ids.
- UI: shadcn components + tokens in globals.css only. Follow §13 of the spec, including the ban list. No gradients,
  no purple, no sparkle icons, no emoji. Colour only via StatusBadge tones from presentation.ts.
- Synthetic data only: emails @example.test, document numbers SYN-, jurisdictions XA–XZ.
