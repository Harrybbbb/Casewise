# Development

```bash
pnpm i && cp .env.example .env
pnpm infra:up && pnpm db:migrate && pnpm db:seed
pnpm dev            # api :4000 (nest --watch), web :3000 (next dev)
pnpm typecheck && pnpm test
```

- Set `MOCK_LATENCY=false` to remove the mock model's simulated 300–900 ms latency.
- Set `LLM_PROVIDER=openai` and `OPENAI_API_KEY` to use a real model (structured output via JSON schema).
- Sample cases live in `packages/db/seed/cases/*.json`; `simulate` on a case injects a fault when
  `ALLOW_FAULT_INJECTION=true`.
- Adding an agent: define its zod I/O in `packages/contracts`, implement `Agent` in `packages/agents/src/agents`, add it to
  the supervisor plan, and add a row to `AGENT_META`.
