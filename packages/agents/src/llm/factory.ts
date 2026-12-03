import { ChatOpenAI } from "@langchain/openai";
import { CasewiseFakeChatModel } from "./fake-chat-model";
import { LangChainLlmProvider } from "./langchain.provider";
import { MockLlmProvider } from "./mock.provider";
import { OpenAiLlmProvider } from "./openai.provider";
import type { LlmProvider } from "./provider";

export const LLM_PROVIDERS = ["mock", "langchain-fake", "langchain-openai", "openai"] as const;
export type LlmProviderName = (typeof LLM_PROVIDERS)[number];

/** Providers that never call out and so get simulated latency in dev. */
export const OFFLINE_PROVIDERS: LlmProviderName[] = ["mock", "langchain-fake"];

export function createLlmProvider(cfg: { provider: LlmProviderName; openaiApiKey?: string; openaiModel?: string }): LlmProvider {
  switch (cfg.provider) {
    case "mock":
      return new MockLlmProvider();
    case "langchain-fake":
      return new LangChainLlmProvider(new CasewiseFakeChatModel(), { name: "langchain:fake" });
    case "langchain-openai":
      if (!cfg.openaiApiKey) throw new Error("OPENAI_API_KEY is required when LLM_PROVIDER=langchain-openai");
      return new LangChainLlmProvider(
        new ChatOpenAI({ model: cfg.openaiModel ?? "gpt-4.1-mini", apiKey: cfg.openaiApiKey, temperature: 0 }),
        { structuredOutput: true, name: "langchain:openai" },
      );
    case "openai":
      return new OpenAiLlmProvider(cfg.openaiApiKey ?? "", cfg.openaiModel);
  }
}
