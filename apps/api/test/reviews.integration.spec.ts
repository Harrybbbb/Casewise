import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testDatabaseUrl } from "./test-db";

// isolated database (created, migrated and emptied by global-setup); fake model, no latency
process.env.DATABASE_URL = testDatabaseUrl();
process.env.USE_FAKE_LLM = "true";
process.env.MOCK_LATENCY = "false";

import { AppModule } from "../src/app.module";
import { configureApp } from "../src/bootstrap";
import { ReviewRunnerService } from "../src/modules/reviews/review-runner.service";

describe("reviews API (integration)", () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
  });
  afterAll(async () => {
    await app.get(ReviewRunnerService).drain();
    await app.close();
  });

  const loadSample = async (ref: string) => (await http.post(`/v1/cases/samples/${ref}`).expect(201)).body.id as string;
  const start = (caseId: string) => http.post(`/v1/cases/${caseId}/reviews`).send({ autonomyMode: "HUMAN_APPROVAL_REQUIRED" });
  const waitFor = async (reviewId: string) => {
    for (let i = 0; i < 100; i++) {
      const res = await http.get(`/v1/reviews/${reviewId}`).expect(200);
      if (["AWAITING_HUMAN", "CLOSED", "FAILED"].includes(res.body.status)) return res.body;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error("review did not finish");
  };
  const decide = (reviewId: string, rationale = "Checked the evidence in the trace.") =>
    http.post(`/v1/reviews/${reviewId}/decision`).send({ action: "REFER_FURTHER", rationale });

  it("start → poll → human decision → 409 on a second decision", async () => {
    const id = await loadSample("CASE-1003");
    const started = await start(id).expect(202);
    const review = await waitFor(started.body.reviewId);

    expect(review.status).toBe("AWAITING_HUMAN");
    expect(review.recommendation.verdict).toBe("REFER");
    expect(review.events[0].type).toBe("review.created");
    expect(review.events.map((e: { seq: number }) => e.seq)).toEqual(review.events.map((_: unknown, i: number) => i + 1));

    const decision = await decide(review.id, "DOB mismatch needs the original passport.").expect(201);
    expect(decision.body).toMatchObject({ actorType: "HUMAN", agreesWithRecommendation: true });

    const again = await http
      .post(`/v1/reviews/${review.id}/decision`)
      .send({ action: "APPROVE", rationale: "Second attempt should be refused.", acknowledgeOverride: true })
      .expect(409);
    expect(again.body.error).toMatchObject({ code: "REVIEW_NOT_AWAITING_DECISION", requestId: expect.any(String) });

    const closed = await http.get(`/v1/reviews/${review.id}`).expect(200);
    expect(closed.body.status).toBe("CLOSED");
    expect(closed.body.events.at(-1).type).toBe("review.closed");
  });

  it("refuses a new review while one waits for a decision, and allows it after the decision", async () => {
    const id = await loadSample("CASE-1002");
    const first = await start(id).expect(202);
    await waitFor(first.body.reviewId);

    const blocked = await start(id).expect(409);
    expect(blocked.body.error).toMatchObject({ code: "REVIEW_AWAITING_DECISION", details: { reviewId: first.body.reviewId } });

    const queue = await http.get("/v1/queue").expect(200);
    expect(queue.body.filter((q: { caseId: string }) => q.caseId === id)).toHaveLength(1);

    await decide(first.body.reviewId).expect(201);
    const next = await start(id).expect(202);
    await waitFor(next.body.reviewId);
  });

  it("lets only one of two simultaneous starts win", async () => {
    const id = await loadSample("CASE-1004");
    const [a, b] = await Promise.all([start(id), start(id)]);
    expect([a.status, b.status].sort()).toEqual([202, 409]);
    const loser = a.status === 409 ? a : b;
    expect(loser.body.error.code).toMatch(/REVIEW_ALREADY_ACTIVE|REVIEW_AWAITING_DECISION/);
    await waitFor((a.status === 202 ? a : b).body.reviewId);
  });

  it("returns validation issues mapped to paths", async () => {
    const res = await http.post("/v1/cases").send({ reference: "bad" }).expect(422);
    expect(res.body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: "reference" })]));
  });
});
