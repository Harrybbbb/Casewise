# Development

```bash
pnpm i && cp .env.example .env
pnpm infra:up && pnpm db:migrate && pnpm db:seed
pnpm dev            # api :4000 (nest --watch), web :3000 (next dev)
pnpm typecheck && pnpm test
```

- `LLM_PROVIDER=langchain-fake` (default) runs every model step through LangChain with a deterministic fake chat model.
- `LLM_PROVIDER=langchain-openai` + `OPENAI_API_KEY` uses LangChain with `ChatOpenAI` and native structured output.
- `LLM_PROVIDER=mock` skips LangChain; `LLM_PROVIDER=openai` calls OpenAI over HTTP directly.
- Set `MOCK_LATENCY=false` to remove simulated latency for the offline providers.
- Sample cases live in `packages/db/seed/cases/*.json`; `simulate` on a case injects a fault when
  `ALLOW_FAULT_INJECTION=true`.
- Adding an agent: define its zod I/O in `packages/contracts`, implement `Agent` in `packages/agents/src/agents`, add it to
  the supervisor plan, and add a row to `AGENT_META`.
