import { Inject, Injectable } from "@nestjs/common";
import {
  type CaseDetail,
  type CaseListItem,
  type CustomerType,
  type Finding,
  issuesToPaths,
  OnboardingCase,
  type ReviewStatus,
  type SampleCaseInfo,
  type Verdict,
} from "@reviewer/contracts";
import { loadSampleCases, type Prisma, SAMPLE_DESCRIPTIONS } from "@reviewer/db";
import { AppError, notFound } from "../../common/app-error";
import { PrismaService } from "../../infrastructure/database/prisma.service";
import { toReviewSummary } from "../reviews/reviews.service";

@Injectable()
export class CasesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(filter: { q?: string; type?: string; status?: string }): Promise<CaseListItem[]> {
    const q = filter.q?.trim();
    const rows = await this.prisma.case.findMany({
      where: {
        ...(filter.type === "INDIVIDUAL" || filter.type === "BUSINESS" ? { customerType: filter.type } : {}),
        ...(q
          ? { OR: [{ reference: { contains: q, mode: "insensitive" } }, { displayName: { contains: q, mode: "insensitive" } }] }
          : {}),
      },
      orderBy: { reference: "asc" },
      include: { reviews: { orderBy: { createdAt: "desc" }, take: 1, include: { recommendation: true } } },
    });
    return rows
      .map((c) => {
        const r = c.reviews[0];
        const data = c.data as OnboardingCase;
        return {
          id: c.id,
          reference: c.reference,
          displayName: c.displayName,
          customerType: c.customerType as CustomerType,
          country: data.address?.country ?? "",
          source: c.source,
          createdAt: c.createdAt.toISOString(),
          updatedAt: (r?.finishedAt ?? r?.createdAt ?? c.createdAt).toISOString(),
          lastReview: r ? { id: r.id, status: r.status as ReviewStatus, verdict: (r.recommendation?.verdict as Verdict) ?? null } : null,
        };
      })
      .filter((c) =>
        !filter.status ? true : filter.status === "NONE" ? c.lastReview === null : c.lastReview?.status === filter.status,
      );
  }

  async get(caseId: string): Promise<CaseDetail> {
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      include: {
        reviews: {
          orderBy: { createdAt: "desc" },
          include: { recommendation: true, decision: true, steps: true },
        },
      },
    });
    if (!c) throw notFound("Case");
    const latest = c.reviews[0];
    const findingCounts: Record<string, number> = {};
    for (const s of latest?.steps ?? []) {
      for (const f of ((s.output as { findings?: Finding[] } | null)?.findings ?? [])) {
        findingCounts[f.severity] = (findingCounts[f.severity] ?? 0) + 1;
      }
    }
    return {
      id: c.id,
      reference: c.reference,
      displayName: c.displayName,
      customerType: c.customerType as CustomerType,
      source: c.source,
      createdAt: c.createdAt.toISOString(),
      data: c.data as OnboardingCase,
      reviews: c.reviews.map(toReviewSummary),
      latest: latest
        ? {
            id: latest.id,
            status: latest.status as ReviewStatus,
            verdict: (latest.recommendation?.verdict as Verdict) ?? null,
            confidence: latest.recommendation ? Number(latest.recommendation.confidence) : null,
            findingCounts,
          }
        : null,
    };
  }

  async create(data: OnboardingCase, source: "form" | "upload" | "seed") {
    try {
      const c = await this.prisma.case.create({
        data: {
          reference: data.reference,
          customerType: data.customerType,
          displayName: data.profile.fullName,
          data: data as unknown as Prisma.InputJsonValue,
          source,
        },
      });
      return { id: c.id, reference: c.reference };
    } catch (err) {
      if ((err as { code?: string }).code === "P2002") {
        throw new AppError(409, "CASE_REFERENCE_TAKEN", `A case with reference ${data.reference} already exists.`);
      }
      throw err;
    }
  }

  /** Parse an uploaded JSON file with the same schema as the form and the seed. */
  async import(buffer: Buffer) {
    let raw: unknown;
    try {
      raw = JSON.parse(buffer.toString("utf8"));
    } catch {
      throw new AppError(422, "VALIDATION_FAILED", "The file is not valid JSON.");
    }
    const parsed = OnboardingCase.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(422, "VALIDATION_FAILED", "The file does not match the case schema.", issuesToPaths(parsed.error.issues));
    }
    return this.create(parsed.data, "upload");
  }

  async samples(): Promise<SampleCaseInfo[]> {
    const samples = loadSampleCases();
    const existing = await this.prisma.case.findMany({
      where: { reference: { in: samples.map((s) => s.reference) } },
      select: { id: true, reference: true },
    });
    const byRef = new Map(existing.map((e) => [e.reference, e.id]));
    return samples.map((s) => ({
      reference: s.reference,
      applicant: s.profile.fullName,
      description: SAMPLE_DESCRIPTIONS[s.reference] ?? "",
      loaded: byRef.has(s.reference),
      caseId: byRef.get(s.reference) ?? null,
    }));
  }

  async loadSample(reference: string) {
    const sample = loadSampleCases().find((s) => s.reference === reference);
    if (!sample) throw notFound("Sample case");
    const existing = await this.prisma.case.findUnique({ where: { reference } });
    if (existing) return { id: existing.id, reference };
    return this.create(sample, "seed");
  }
}
