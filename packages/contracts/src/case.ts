import { z } from "zod";

export const CustomerType = z.enum(["INDIVIDUAL", "BUSINESS"]);
export type CustomerType = z.infer<typeof CustomerType>;

export const DocumentType = z.enum([
  "PASSPORT",
  "NATIONAL_ID",
  "DRIVING_LICENCE",
  "PROOF_OF_ADDRESS",
  "CERTIFICATE_OF_INCORPORATION",
  "UBO_DECLARATION",
  "BANK_STATEMENT",
]);
export type DocumentType = z.infer<typeof DocumentType>;

export const SupportingDocument = z.object({
  id: z.string(),
  type: DocumentType,
  number: z.string().startsWith("SYN-").optional(),
  issuedOn: z.iso.date().optional(),
  expiresOn: z.iso.date().optional(),
  extracted: z
    .object({
      fullName: z.string().optional(),
      dateOfBirth: z.iso.date().optional(),
      addressLine: z.string().optional(),
    })
    .default({}),
  status: z.enum(["RECEIVED", "UNREADABLE"]).default("RECEIVED"),
});
export type SupportingDocument = z.infer<typeof SupportingDocument>;

export const Address = z.object({
  line1: z.string().min(1),
  line2: z.string().optional(),
  city: z.string().min(1),
  postcode: z.string().min(1),
  country: z.string().length(2),
  since: z.iso.date().optional(),
});
export type Address = z.infer<typeof Address>;

export const SimulatedAgent = z.enum([
  "document-completeness",
  "identity-consistency",
  "risk-indicator",
  "recommendation",
]);
export const SimulatedFault = z.enum(["timeout", "throw", "invalid_output", "flaky_once"]);
export type SimulatedFault = z.infer<typeof SimulatedFault>;

export const OnboardingCase = z.object({
  reference: z.string().regex(/^CASE-\d{4}$/),
  customerType: CustomerType,
  profile: z.object({
    fullName: z.string().min(1),
    email: z.email().endsWith("@example.test"),
    phone: z.string().optional(),
    productRequested: z.enum(["CURRENT_ACCOUNT", "BUSINESS_ACCOUNT", "SAVINGS"]),
  }),
  identity: z.object({
    dateOfBirth: z.iso.date().optional(),
    nationality: z.string().length(2).optional(),
    registrationNumber: z.string().optional(),
    directors: z.array(z.object({ fullName: z.string(), dateOfBirth: z.iso.date().optional() })).default([]),
  }),
  address: Address,
  employment: z.object({
    status: z.enum(["EMPLOYED", "SELF_EMPLOYED", "UNEMPLOYED", "RETIRED", "STUDENT", "N/A"]),
    employerOrCompany: z.string().optional(),
    industry: z.string().optional(),
    annualIncomeBand: z.enum(["<25K", "25-50K", "50-100K", "100-250K", ">250K"]).optional(),
    sourceOfFunds: z.string().optional(),
  }),
  documents: z.array(SupportingDocument),
  riskIndicators: z.object({
    selfDeclaredPep: z.boolean().default(false),
    expectedMonthlyVolumeGbp: z.number().nonnegative().optional(),
    cashIntensive: z.boolean().default(false),
    adverseMediaNote: z.string().optional(),
  }),
  // dev-only fault injection; ignored unless ALLOW_FAULT_INJECTION=true
  simulate: z.object({ agent: SimulatedAgent, fault: SimulatedFault }).optional(),
});
export type OnboardingCase = z.infer<typeof OnboardingCase>;
export type OnboardingCaseInput = z.input<typeof OnboardingCase>;
