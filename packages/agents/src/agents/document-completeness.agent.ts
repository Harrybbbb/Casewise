import { z } from "zod";
import { CustomerType, DocumentCompletenessOutput, type Finding, SupportingDocument } from "@reviewer/contracts";
import type { Agent } from "../core/agent";
import { PHOTO_ID_TYPES, PROOF_OF_ADDRESS_MAX_AGE_DAYS, REQUIRED_DOCUMENTS } from "../reference/required-documents";
import { daysBetween, FindingIds, normaliseName } from "../util";

export const DocumentCompletenessInput = z.object({
  customerType: CustomerType,
  documents: z.array(SupportingDocument),
  directors: z.array(z.object({ fullName: z.string(), dateOfBirth: z.string().optional() })),
  asOf: z.iso.date(),
});

/** Rule-based by design: no model call. */
export const documentCompletenessAgent: Agent<typeof DocumentCompletenessInput, typeof DocumentCompletenessOutput> = {
  id: "document-completeness",
  goal: "Decide whether the case has every document policy requires, and whether each is usable.",
  role: "SPECIALIST",
  input: DocumentCompletenessInput,
  output: DocumentCompletenessOutput,
  timeoutMs: 5000,
  maxAttempts: 3,
  async run(input, ctx) {
    await ctx.pace();
    const asOf = new Date(`${input.asOf}T00:00:00Z`);
    const ids = new FindingIds("document-completeness");
    const findings: Finding[] = [];
    const required: { requirement: string; satisfiedBy: string | null }[] = [];
    const docs = input.documents.map((d, index) => ({ ...d, index }));

    // usability checks on every document
    for (const d of docs) {
      if (d.status === "UNREADABLE") {
        findings.push({
          id: ids.next("DOC_UNREADABLE"),
          code: "DOC_UNREADABLE",
          severity: "MEDIUM",
          title: "Document unreadable",
          detail: `Document ${d.id} (${d.type.toLowerCase().replace(/_/g, " ")}) could not be read.`,
          evidence: [{ path: `documents[${d.index}].status`, observed: "UNREADABLE", expected: "RECEIVED" }],
        });
      }
      if (PHOTO_ID_TYPES.includes(d.type) && d.expiresOn && daysBetween(d.expiresOn, asOf) > 0) {
        findings.push({
          id: ids.next("DOC_EXPIRED"),
          code: "DOC_EXPIRED",
          severity: "HIGH",
          title: "Photo ID expired",
          detail: `Document ${d.id} expired on ${d.expiresOn}.`,
          evidence: [{ path: `documents[${d.index}].expiresOn`, observed: d.expiresOn, expected: `after ${input.asOf}` }],
        });
      }
    }
    const usable = (d: (typeof docs)[number]) =>
      d.status === "RECEIVED" && !(d.expiresOn && daysBetween(d.expiresOn, asOf) > 0);

    const missing = (requirement: string, observed: string) => {
      findings.push({
        id: ids.next("DOC_MISSING_REQUIRED"),
        code: "DOC_MISSING_REQUIRED",
        severity: "HIGH",
        title: "Required document missing",
        detail: `${requirement} was not provided.`,
        evidence: [{ path: "documents", observed, expected: requirement }],
      });
    };

    if (input.customerType === "INDIVIDUAL") {
      const [idReq, poaReq] = REQUIRED_DOCUMENTS.INDIVIDUAL;
      const id = docs.find((d) => PHOTO_ID_TYPES.includes(d.type) && usable(d));
      required.push({ requirement: idReq, satisfiedBy: id?.id ?? null });
      if (!docs.some((d) => PHOTO_ID_TYPES.includes(d.type))) missing(idReq, "No photo ID provided");

      const poa = docs.find((d) => d.type === "PROOF_OF_ADDRESS");
      if (!poa) {
        required.push({ requirement: poaReq, satisfiedBy: null });
        missing(poaReq, "No proof of address provided");
      } else {
        const age = poa.issuedOn ? daysBetween(poa.issuedOn, asOf) : Infinity;
        const fresh = age <= PROOF_OF_ADDRESS_MAX_AGE_DAYS;
        required.push({ requirement: poaReq, satisfiedBy: fresh && usable(poa) ? poa.id : null });
        if (!fresh) {
          findings.push({
            id: ids.next("DOC_STALE_PROOF_OF_ADDRESS"),
            code: "DOC_STALE_PROOF_OF_ADDRESS",
            severity: "MEDIUM",
            title: "Proof of address is out of date",
            detail: poa.issuedOn
              ? `Proof of address was issued ${age} days ago; the limit is ${PROOF_OF_ADDRESS_MAX_AGE_DAYS}.`
              : "Proof of address has no issue date.",
            evidence: [
              {
                path: `documents[${poa.index}].issuedOn`,
                observed: poa.issuedOn ? `${poa.issuedOn} (${age} days old)` : "not provided",
                expected: `≤ ${PROOF_OF_ADDRESS_MAX_AGE_DAYS} days old`,
              },
            ],
          });
        }
      }
    } else {
      const [coiReq, uboReq, dirReq] = REQUIRED_DOCUMENTS.BUSINESS;
      for (const [req, type] of [
        [coiReq, "CERTIFICATE_OF_INCORPORATION"],
        [uboReq, "UBO_DECLARATION"],
      ] as const) {
        const d = docs.find((x) => x.type === type);
        required.push({ requirement: req, satisfiedBy: d && usable(d) ? d.id : null });
        if (!d) missing(req, `No ${type.toLowerCase().replace(/_/g, " ")} provided`);
      }
      input.directors.forEach((dir, i) => {
        const d = docs.find(
          (x) => PHOTO_ID_TYPES.includes(x.type) && x.extracted.fullName && normaliseName(x.extracted.fullName) === normaliseName(dir.fullName),
        );
        required.push({ requirement: `${dirReq}: ${dir.fullName}`, satisfiedBy: d && usable(d) ? d.id : null });
        if (!d) {
          findings.push({
            id: ids.next("DOC_MISSING_REQUIRED"),
            code: "DOC_MISSING_REQUIRED",
            severity: "HIGH",
            title: "Director ID missing",
            detail: `No photo ID was provided for director ${dir.fullName}.`,
            evidence: [{ path: `identity.directors[${i}].fullName`, observed: dir.fullName, expected: "A matching photo ID" }],
          });
        }
      });
    }

    return { required, findings, complete: required.every((r) => r.satisfiedBy !== null) };
  },
};
