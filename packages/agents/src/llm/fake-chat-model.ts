import type { BaseMessage } from "@langchain/core/messages";
import { SimpleChatModel } from "@langchain/core/language_models/chat_models";
import { z } from "zod";
import { type MockOverrides, MockLlmProvider } from "./mock.provider";
import type { LlmTask } from "./provider";

/**
 * A LangChain chat model that needs no API key and answers deterministically.
 * It reads the task and the <data> block from the prompt and replies with the same JSON the mock provider
 * would, so the full LangChain path (prompt → model → parse → validate) runs in dev, CI and tests.
 * `overrides` simulate a misbehaving model (e.g. one that tries to relax the verdict).
 */
export class CasewiseFakeChatModel extends SimpleChatModel {
  private readonly mock: MockLlmProvider;

  constructor(fields: { overrides?: MockOverrides } = {}) {
    super({});
    this.mock = new MockLlmProvider(fields.overrides);
  }

  _llmType(): string {
    return "casewise-fake";
  }

  async _call(messages: BaseMessage[]): Promise<string> {
    const human = String(messages.at(-1)?.content ?? "");
    const task = /^Task: ([\w.]+)/m.exec(human)?.[1] as LlmTask | undefined;
    const data = /<data>\n([\s\S]*)\n<\/data>/.exec(human)?.[1];
    if (!task || data === undefined) return "I can only answer Casewise task prompts.";
    const reply = await this.mock.complete({ task, system: "", input: JSON.parse(data), schema: z.any() });
    return JSON.stringify(reply);
  }
}
