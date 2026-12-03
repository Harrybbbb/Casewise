# Progress

- [x] Phase 0 — Foundation (monorepo, config, compose, env, spec, CLAUDE.md)
- [x] Phase 1 — Contracts + DB
- [x] Phase 2 — Agent runtime + tests
- [x] Phase 3 — API
- [x] Phase 4 — Web
- [x] Phase 5 — Docs
- [x] Phase 6 — Final checks (lint, typecheck, 30 tests, build all green; CASE-1001/1004/1005/1006 exercised end to end)

Current state: all phases complete.

- [x] Renamed to Casewise; spec file removed (design rules moved to ADR 0004)
- [x] LangChain provider + deterministic fake chat model (default `LLM_PROVIDER=langchain-fake`)

Next steps (not started): dark-mode toggle, ChatAnthropic in the provider factory, ESLint config, SSE instead of polling, worker process.
