import type { DocumentType } from "@reviewer/contracts";

export const PHOTO_ID_TYPES: DocumentType[] = ["PASSPORT", "NATIONAL_ID", "DRIVING_LICENCE"];
export const PROOF_OF_ADDRESS_MAX_AGE_DAYS = 90;

export const REQUIRED_DOCUMENTS = {
  INDIVIDUAL: ["One photo ID (passport, national ID or driving licence)", "Proof of address issued within 90 days"],
  BUSINESS: ["Certificate of incorporation", "UBO declaration", "One photo ID per listed director"],
} as const;
