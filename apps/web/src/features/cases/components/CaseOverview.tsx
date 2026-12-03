import type { OnboardingCase } from "@reviewer/contracts";
import { KeyValueGrid, fieldAnchor } from "@/components/data-display/KeyValueGrid";
import { Section } from "@/components/data-display/Section";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/formatting/time";
import { humanise, PRODUCT_LABEL } from "@/lib/formatting/labels";
import { cn } from "@/lib/utils";
import { TONE_CLASSES, type Tone } from "@/features/reviews/presentation";
import { TriangleAlert } from "lucide-react";

const yesNo = (b?: boolean) => (b ? "Yes" : "No");

export function CaseOverview({ data, flags = {} }: { data: OnboardingCase; flags?: Record<string, Tone> }) {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Profile">
        <KeyValueGrid
          flags={flags}
          items={[
            { label: "Name", value: data.profile.fullName, path: "profile.fullName" },
            { label: "Email", value: data.profile.email, path: "profile.email", mono: true },
            { label: "Phone", value: data.profile.phone, path: "profile.phone", mono: true },
            { label: "Product", value: PRODUCT_LABEL[data.profile.productRequested], path: "profile.productRequested" },
          ]}
        />
      </Section>
      <Section title="Identity">
        <KeyValueGrid
          flags={flags}
          items={[
            ...(data.customerType === "INDIVIDUAL"
              ? [
                  { label: "Date of birth", value: data.identity.dateOfBirth && formatDate(data.identity.dateOfBirth), path: "identity.dateOfBirth" },
                  { label: "Nationality", value: data.identity.nationality, path: "identity.nationality", mono: true },
                ]
              : [{ label: "Registration number", value: data.identity.registrationNumber, path: "identity.registrationNumber", mono: true }]),
            ...data.identity.directors.flatMap((d, i) => [
              { label: `Director ${i + 1}`, value: d.fullName, path: `identity.directors[${i}].fullName` },
              { label: `Director ${i + 1} date of birth`, value: d.dateOfBirth && formatDate(d.dateOfBirth), path: `identity.directors[${i}].dateOfBirth` },
            ]),
          ]}
        />
      </Section>
      <Section title="Address">
        <KeyValueGrid
          flags={flags}
          items={[
            { label: "Line 1", value: data.address.line1, path: "address.line1" },
            { label: "Line 2", value: data.address.line2, path: "address.line2" },
            { label: "City", value: data.address.city, path: "address.city" },
            { label: "Postcode", value: data.address.postcode, path: "address.postcode", mono: true },
            { label: "Country", value: data.address.country, path: "address.country", mono: true },
            { label: "Resident since", value: data.address.since && formatDate(data.address.since), path: "address.since" },
          ]}
        />
      </Section>
      <Section title="Employment">
        <KeyValueGrid
          flags={flags}
          items={[
            { label: "Status", value: humanise(data.employment.status), path: "employment.status" },
            { label: "Employer or company", value: data.employment.employerOrCompany, path: "employment.employerOrCompany" },
            { label: "Industry", value: data.employment.industry, path: "employment.industry" },
            { label: "Annual income", value: data.employment.annualIncomeBand, path: "employment.annualIncomeBand", mono: true },
            { label: "Source of funds", value: data.employment.sourceOfFunds, path: "employment.sourceOfFunds" },
          ]}
        />
      </Section>
      <Section title="Risk indicators">
        <KeyValueGrid
          flags={flags}
          items={[
            { label: "Self-declared PEP", value: yesNo(data.riskIndicators.selfDeclaredPep), path: "riskIndicators.selfDeclaredPep" },
            { label: "Cash-intensive", value: yesNo(data.riskIndicators.cashIntensive), path: "riskIndicators.cashIntensive" },
            {
              label: "Expected monthly volume",
              value: data.riskIndicators.expectedMonthlyVolumeGbp !== undefined ? `£${data.riskIndicators.expectedMonthlyVolumeGbp.toLocaleString("en-GB")}` : undefined,
              path: "riskIndicators.expectedMonthlyVolumeGbp",
              mono: true,
            },
            { label: "Adverse media note", value: data.riskIndicators.adverseMediaNote, path: "riskIndicators.adverseMediaNote" },
          ]}
        />
      </Section>
      <Section title="Documents" description={`${data.documents.length} received`}>
        <DocumentsTable data={data} flags={flags} />
      </Section>
    </div>
  );
}

export function DocumentsTable({ data, flags = {} }: { data: OnboardingCase; flags?: Record<string, Tone> }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="overflow-x-auto">
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow>
            {["Type", "Number", "Issued", "Expires", "Name on document", "Status"].map((h) => (
              <TableHead key={h} className="h-9 text-xs text-muted-foreground">{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.documents.map((d, i) => {
            const tone = flags[`documents[${i}]`];
            const expired = d.expiresOn && d.expiresOn < today;
            return (
              <TableRow key={d.id} id={fieldAnchor(`documents[${i}]`)} className={cn("h-10 scroll-mt-24 border-l-2 border-l-transparent", tone && TONE_CLASSES[tone].rule)}>
                <TableCell>{humanise(d.type)}</TableCell>
                <TableCell className="font-mono text-xs">{d.number ?? <span className="text-muted-foreground italic">Not provided</span>}</TableCell>
                <TableCell className="tabular">{d.issuedOn ? formatDate(d.issuedOn) : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className={cn("tabular", expired && TONE_CLASSES.refer.text)}>
                  {d.expiresOn ? formatDate(d.expiresOn) : <span className="text-muted-foreground">—</span>}
                  {expired && <StatusBadge className="ml-2" p={{ label: "Expired", icon: TriangleAlert, tone: "refer" }} />}
                </TableCell>
                <TableCell className="max-w-48 truncate">{d.extracted.fullName ?? <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell>{humanise(d.status)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
