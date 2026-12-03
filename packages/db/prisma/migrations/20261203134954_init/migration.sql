-- CreateEnum
CREATE TYPE "CustomerType" AS ENUM ('INDIVIDUAL', 'BUSINESS');

-- CreateEnum
CREATE TYPE "AutonomyMode" AS ENUM ('HUMAN_APPROVAL_REQUIRED', 'HUMAN_REVIEW_ON_EXCEPTION');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('QUEUED', 'RUNNING', 'RECOMMENDED', 'AWAITING_HUMAN', 'AUTO_DECIDED', 'CLOSED', 'FAILED');

-- CreateEnum
CREATE TYPE "StepStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "Verdict" AS ENUM ('APPROVE', 'REJECT', 'REFER');

-- CreateEnum
CREATE TYPE "DecisionAction" AS ENUM ('APPROVE', 'REJECT', 'REFER_FURTHER');

-- CreateEnum
CREATE TYPE "DecisionActor" AS ENUM ('POLICY', 'HUMAN');

-- CreateTable
CREATE TABLE "cases" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "customer_type" "CustomerType" NOT NULL,
    "display_name" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "source" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'QUEUED',
    "autonomy_mode" "AutonomyMode" NOT NULL,
    "policy_version" TEXT NOT NULL,
    "case_snapshot" JSONB NOT NULL,
    "case_snapshot_hash" TEXT NOT NULL,
    "policy_evaluation" JSONB,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "failure_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_steps" (
    "id" UUID NOT NULL,
    "review_id" UUID NOT NULL,
    "agent_id" TEXT NOT NULL,
    "stage" INTEGER NOT NULL,
    "status" "StepStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "output" JSONB,
    "error_kind" TEXT,
    "duration_ms" INTEGER,
    "degraded" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "agent_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_events" (
    "id" BIGSERIAL NOT NULL,
    "review_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recommendations" (
    "id" UUID NOT NULL,
    "review_id" UUID NOT NULL,
    "verdict" "Verdict" NOT NULL,
    "rule_floor" "Verdict" NOT NULL,
    "confidence" DECIMAL(4,3) NOT NULL,
    "summary" TEXT NOT NULL,
    "reasons" JSONB NOT NULL,
    "inputs_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decisions" (
    "id" UUID NOT NULL,
    "review_id" UUID NOT NULL,
    "action" "DecisionAction" NOT NULL,
    "actor_type" "DecisionActor" NOT NULL,
    "actor" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "policy_version" TEXT NOT NULL,
    "policy_checks" JSONB NOT NULL,
    "agrees_with_recommendation" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "decisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cases_reference_key" ON "cases"("reference");

-- CreateIndex
CREATE INDEX "reviews_status_created_at_idx" ON "reviews"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "agent_steps_review_id_agent_id_key" ON "agent_steps"("review_id", "agent_id");

-- CreateIndex
CREATE INDEX "review_events_created_at_idx" ON "review_events"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "review_events_review_id_seq_key" ON "review_events"("review_id", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "recommendations_review_id_key" ON "recommendations"("review_id");

-- CreateIndex
CREATE UNIQUE INDEX "decisions_review_id_key" ON "decisions"("review_id");

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_steps" ADD CONSTRAINT "agent_steps_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_events" ADD CONSTRAINT "review_events_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
