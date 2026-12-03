import { AGENT_META, type AgentId } from "@reviewer/contracts";

const FIELDS: Record<string, string> = {
  "profile.fullName": "Name on the form",
  "profile.email": "Email",
  "profile.phone": "Phone",
  "profile.productRequested": "Product",
  "identity.dateOfBirth": "Date of birth on the form",
  "identity.nationality": "Nationality",
  "identity.registrationNumber": "Registration number",
  "address.line1": "Address on the form",
  "address.city": "City",
  "address.postcode": "Postcode",
  "address.country": "Country of residence",
  "employment.status": "Employment status",
  "employment.employerOrCompany": "Employer or company",
  "employment.annualIncomeBand": "Annual income",
  "employment.sourceOfFunds": "Source of funds",
  "riskIndicators.selfDeclaredPep": "Self-declared PEP",
  "riskIndicators.cashIntensive": "Cash-intensive activity",
  "riskIndicators.expectedMonthlyVolumeGbp": "Expected monthly volume (GBP)",
  "riskIndicators.adverseMediaNote": "Adverse media note",
  documents: "Documents",
};
const DOC_FIELDS: Record<string, string> = {
  issuedOn: "issue date",
  expiresOn: "expiry date",
  status: "status",
  number: "number",
  "extracted.fullName": "name",
  "extracted.dateOfBirth": "date of birth",
  "extracted.addressLine": "address",
};

/** Turn a JSON path into the case ("documents[1].issuedOn") into words ("Document 2 · issue date"). */
export function fieldLabel(path: string): string {
  if (FIELDS[path]) return FIELDS[path]!;
  let m = /^documents\[(\d+)\]\.(.+)$/.exec(path);
  if (m) return `Document ${Number(m[1]) + 1} · ${DOC_FIELDS[m[2]!] ?? m[2]}`;
  m = /^identity\.directors\[(\d+)\]\.(fullName|dateOfBirth)$/.exec(path);
  if (m) return `Director ${Number(m[1]) + 1} · ${m[2] === "fullName" ? "name" : "date of birth"}`;
  m = /^agents\.(.+)$/.exec(path);
  if (m) return `${AGENT_META[m[1] as AgentId]?.name ?? m[1]} check`;
  return path;
}
