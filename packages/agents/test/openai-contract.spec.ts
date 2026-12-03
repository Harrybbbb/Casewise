import { ChatOpenAI } from "@langchain/openai";
import { describe, expect, it } from "vitest";
import { GuardedLlmProvider, LangChainLlmProvider } from "../src";
import { review, sampleCase } from "./helpers";

/**
 * Contract test for the real-model path, offline: ChatOpenAI talks to a stub fetch that
 * plays OpenAI. Proves the request we send and that replies flow through every guardrail.
 */
const FAKE_KEY = "sk-test-not-a-real-key-000000000000";
const UNSUPPORTED_IN_STRICT = ["maxLength", "minLength", "minItems", "maxItems", "minimum", "maximum", "$schema"];

function stubOpenAI(reply: (task: string, data: Record<string, unknown>) => unknown) {
  const requests: { url: string; headers: Record<string, string>; body: Record<string, any> }[] = [];
  const fetch = async (url: string, init: { body: string; headers: Record<string, string> }) => {
    const body = JSON.parse(init.body);
    requests.push({ url: String(url), headers: Object.fromEntries(new Headers(init.headers).entries()), body });
    const task = body.response_format.json_schema.name.replace(/_/g, ".").replace("name.compare", "name_compare").replace("free.text", "free_text");
    const human = body.messages.at(-1).content as string;
    const data = JSON.parse(/<data>\n([\s\S]*)\n<\/data>/.exec(human)![1]!);
    const content = JSON.stringify(reply(task, data));
    return new Response(
      JSON.stringify({ id: "c", object: "chat.completion", created: 0, model: body.model, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }] }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  const model = new ChatOpenAI({ model: "gpt-4.1-mini", apiKey: FAKE_KEY, temperature: 0, maxRetries: 0, configuration: { fetch: fetch as never } });
  return { requests, llm: new GuardedLlmProvider(new LangChainLlmProvider(model, { structuredOutput: true })) };
}

const sensible = (task: string, data: any) => {
  if (task === "identity.name_compare") return { result: "VARIANT", rationale: "Hyphenation differs." };
  if (task === "risk.free_text") return { relevant: false, severity: "INFO", reason: "Specific source." };
  const material = (data.findings as { id: string; severity: string; title: string }[]).filter((f) => f.severity !== "LOW" && f.severity !== "INFO");
  return material.length
    ? { verdict: data.ruleFloor, confidence: 0.7, summary: "Needs review.", reasons: material.map((f) => ({ text: f.title, findingIds: [f.id] })) }
    : { verdict: "APPROVE", confidence: 0.9, summary: "Clean case.", reasons: [{ text: "No findings.", findingIds: [] }] };
};

describe("OpenAI via LangChain (contract, offline)", () => {
  it("sends strict structured-output requests with case data only inside the data block", async () => {
    const { requests, llm } = stubOpenAI(sensible);
    const { outcome } = await review(sampleCase("CASE-1003"), { llm });
    expect(outcome.recommendation?.verdict).toBe("REFER");
    expect(requests.length).toBeGreaterThan(0);
    for (const r of requests) {
      expect(r.url).toContain("/chat/completions");
      expect(r.body.temperature).toBe(0);
      expect(r.body.response_format.type).toBe("json_schema");
      expect(r.body.response_format.json_schema.strict).toBe(true);
      const schema = JSON.stringify(r.body.response_format.json_schema.schema);
      for (const k of UNSUPPORTED_IN_STRICT) expect(schema).not.toContain(`"${k}"`);
      expect(r.body.messages[0].content).not.toContain("Okonkwo"); // case data never in the instructions
      expect(r.body.messages[1].content).toMatch(/<data>/);
      expect(JSON.stringify(r.body)).not.toContain(FAKE_KEY); // key travels only in the auth header
      expect(r.headers.authorization).toBe(`Bearer ${FAKE_KEY}`);
    }
  });

  it("auto-approves a clean case only through the policy", async () => {
    const { llm } = stubOpenAI(sensible);
    const { outcome, executor } = await review(sampleCase("CASE-1001"), { llm });
    expect(outcome.recommendation?.verdict).toBe("APPROVE");
    expect(executor.executed).toEqual(["rev_test"]);
  });

  it("holds the line when the real model misbehaves", async () => {
    // model approves everything, invents a finding id, and claims high confidence
    const { llm } = stubOpenAI((task, data) =>
      task === "recommendation.explain"
        ? { verdict: "APPROVE", confidence: 1, summary: "Approved.", reasons: [{ text: "x", findingIds: ["made-up:1"] }] }
        : sensible(task, data),
    );
    const { outcome } = await review(sampleCase("CASE-1005"), { llm });
    expect(outcome.recommendation?.verdict).toBe("REJECT");
    expect(outcome.recommendation?.degraded).toBe(true);
    expect(outcome.status).toBe("AWAITING_HUMAN");
  });

  it("rejects a reply that breaks the zod limits the wire schema could not express", async () => {
    const { llm } = stubOpenAI((task, data) =>
      task === "recommendation.explain" ? { ...(sensible(task, data) as object), confidence: 7, summary: "x".repeat(600) } : sensible(task, data),
    );
    const { sink } = await review(sampleCase("CASE-1002"), { llm });
    const failed = sink.ofType("step.attempt_failed").filter((e) => e.agentId === "recommendation");
    expect(failed.every((e) => e.kind === "INVALID_OUTPUT")).toBe(true);
    expect(failed).toHaveLength(2);
  });
});
