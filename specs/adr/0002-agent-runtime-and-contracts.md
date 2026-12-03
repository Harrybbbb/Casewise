# ADR 0002: Agent runtime and typed contracts

Status: accepted

## Context
Agents must be more than functions: explicit goals, typed I/O, bounded execution, and failures that cannot leak into an
unsafe outcome.

## Decision
- An agent is a value: `id`, `goal`, `role`, zod `input` / `output`, `timeoutMs`, `maxAttempts`, `run()`, optional `fallback()`.
- Agents are only called through `runAgent()`: parse input, per-attempt timeout via `AbortSignal`, bounded retries with
  jittered backoff, parse output, emit an event for every state change.
- A fixed staged plan in the supervisor; hand-offs are validated with `RecommendationInput.parse()` and hashed.
- IO goes through two interfaces: `EventSink` (the API implements it with Prisma) and `LlmProvider`. Every model
  call goes through LangChain (`ChatPromptTemplate` → `BaseChatModel`) wrapped by `GuardedLlmProvider`.
  `USE_FAKE_LLM` picks a deterministic fake chat model or ChatOpenAI with strict structured output; nothing else
  changes. Model output is always re-validated by the agent.
- The recommendation agent's verdict is the stricter of a deterministic rule floor and the model's verdict, and every
  cited finding id must exist.

## Consequences
Deterministic tests with a mock provider and an in-memory sink. Adding a real vendor means a new agent implementation
behind the same contract.
