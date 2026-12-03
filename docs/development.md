# Development

```bash
pnpm i && cp .env.example .env
pnpm infra:up && pnpm db:migrate && pnpm db:seed
pnpm dev            # api :4000 (nest --watch), web :3000 (next dev)
pnpm typecheck && pnpm test
```

- `USE_FAKE_LLM=true` (default): LangChain with the deterministic fake chat model; no key, no network.
- `USE_FAKE_LLM=false`: LangChain with ChatOpenAI; put `OPENAI_API_KEY` in `.env` and restart the API.
- `pnpm eval` runs the evaluation harness against whichever model is selected.
- Set `MOCK_LATENCY=false` to remove simulated latency for the fake model.
- Sample cases live in `packages/db/seed/cases/*.json`; `simulate` on a case injects a fault when
  `ALLOW_FAULT_INJECTION=true`.
- Adding an agent: define its zod I/O in `packages/contracts`, implement `Agent` in `packages/agents/src/agents`, add it to
  the supervisor plan, and add a row to `AGENT_META`.
