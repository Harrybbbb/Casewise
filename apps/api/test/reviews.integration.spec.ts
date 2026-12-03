import "reflect-metadata";
import path from "node:path";
import { config } from "dotenv";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

config({ path: path.resolve(__dirname, "../../../.env") });
process.env.MOCK_LATENCY = "false";

import { AppModule } from "../src/app.module";
import { configureApp } from "../src/bootstrap";
import { ReviewRunnerService } from "../src/modules/reviews/review-runner.service";

/** Requires the database from `pnpm infra:up && pnpm db:migrate && pnpm db:seed`. */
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

  const caseId = async (ref: string) => {
    const res = await http.get("/v1/cases").query({ q: ref }).expect(200);
    return res.body[0].id as string;
  };
  const waitFor = async (reviewId: string) => {
    for (let i = 0; i < 100; i++) {
      const res = await http.get(`/v1/reviews/${reviewId}`).expect(200);
      if (["AWAITING_HUMAN", "CLOSED", "FAILED"].includes(res.body.status)) return res.body;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error("review did not finish");
  };

  it("start → poll → human decision → 409 on a second decision", async () => {
    const id = await caseId("CASE-1003");
    const start = await http.post(`/v1/cases/${id}/reviews`).send({ autonomyMode: "HUMAN_APPROVAL_REQUIRED" }).expect(202);
    const review = await waitFor(start.body.reviewId);

    expect(review.status).toBe("AWAITING_HUMAN");
    expect(review.recommendation.verdict).toBe("REFER");
    expect(review.events[0].type).toBe("review.created");
    expect(review.events.map((e: { seq: number }) => e.seq)).toEqual(review.events.map((_: unknown, i: number) => i + 1));

    const decision = await http
      .post(`/v1/reviews/${review.id}/decision`)
      .send({ action: "REFER_FURTHER", rationale: "DOB mismatch needs the original passport." })
      .expect(201);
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

  it("refuses a second active review for the same case", async () => {
    const id = await caseId("CASE-1002");
    const first = await http.post(`/v1/cases/${id}/reviews`).send({ autonomyMode: "HUMAN_APPROVAL_REQUIRED" }).expect(202);
    const second = await http.post(`/v1/cases/${id}/reviews`).send({ autonomyMode: "HUMAN_APPROVAL_REQUIRED" });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("REVIEW_ALREADY_ACTIVE");
    await waitFor(first.body.reviewId);
  });

  it("returns validation issues mapped to paths", async () => {
    const res = await http.post("/v1/cases").send({ reference: "bad" }).expect(422);
    expect(res.body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: "reference" })]));
  });
});
