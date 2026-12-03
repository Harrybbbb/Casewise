import { ChatOpenAI } from "@langchain/openai";
import { CasewiseFakeChatModel } from "./fake-chat-model";
import { type GuardrailOptions, GuardedLlmProvider } from "./guardrails";
import { LangChainLlmProvider } from "./langchain.provider";
import type { LlmProvider } from "./provider";

export interface LlmConfig {
  /** true → LangChain with the deterministic fake chat model; false → LangChain with ChatOpenAI. */
  useFakeLlm: boolean;
  openaiApiKey?: string;
  openaiModel?: string;
  /** Per-request timeout given to the OpenAI client (our own per-attempt timeout still applies). */
  requestTimeoutMs?: number;
  guardrails?: GuardrailOptions;
}

/**
 * The one place that decides which model runs. Both paths go through the same LangChain chain
 * and the same guardrails, so switching USE_FAKE_LLM changes the model and nothing else.
 */
export function createLlmProvider(cfg: LlmConfig): GuardedLlmProvider {
  let inner: LlmProvider;
  if (cfg.useFakeLlm) {
    inner = new LangChainLlmProvider(new CasewiseFakeChatModel(), { name: "langchain:fake" });
  } else {
    if (!cfg.openaiApiKey) throw new Error("OPENAI_API_KEY is required when USE_FAKE_LLM=false");
    const model = cfg.openaiModel ?? "gpt-4.1-mini";
    inner = new LangChainLlmProvider(
      new ChatOpenAI({
        model,
        apiKey: cfg.openaiApiKey,
        temperature: 0,
        maxRetries: 1, // our runtime owns retries and backoff
        timeout: cfg.requestTimeoutMs ?? 15_000,
      }),
      { structuredOutput: true, name: `langchain:openai:${model}` },
    );
  }
  return new GuardedLlmProvider(inner, cfg.guardrails);
}
