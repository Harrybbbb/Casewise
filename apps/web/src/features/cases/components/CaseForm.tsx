"use client";
import { type ReactNode, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { DocumentType, issuesToPaths, OnboardingCase } from "@reviewer/contracts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InlineAlert } from "@/components/feedback/InlineAlert";
import { ApiClientError } from "@/lib/api/client";
import { humanise } from "@/lib/formatting/labels";
import { useCreateCase } from "../api/queries";

type Doc = { type: string; number: string; issuedOn: string; expiresOn: string; fullName: string; dateOfBirth: string; addressLine: string };
const emptyDoc = (type = "PASSPORT"): Doc => ({ type, number: "SYN-", issuedOn: "", expiresOn: "", fullName: "", dateOfBirth: "", addressLine: "" });

const initial = {
  reference: "",
  customerType: "INDIVIDUAL",
  fullName: "",
  email: "",
  productRequested: "CURRENT_ACCOUNT",
  dateOfBirth: "",
  nationality: "XA",
  line1: "",
  city: "",
  postcode: "",
  country: "XA",
  employmentStatus: "EMPLOYED",
  employer: "",
  incomeBand: "25-50K",
  sourceOfFunds: "",
  selfDeclaredPep: false,
  cashIntensive: false,
  expectedMonthlyVolumeGbp: "",
  adverseMediaNote: "",
};

const opt = (s: string) => (s.trim() === "" ? undefined : s.trim());

export function CaseForm({ onDone }: { onDone: () => void }) {
  const [v, setV] = useState(initial);
  const [docs, setDocs] = useState<Doc[]>([emptyDoc("PASSPORT"), emptyDoc("PROOF_OF_ADDRESS")]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useCreateCase();
  const router = useRouter();
  const set = (k: keyof typeof initial) => (val: string | boolean) => setV((p) => ({ ...p, [k]: val }));

  const build = () => ({
    reference: v.reference.trim(),
    customerType: v.customerType,
    profile: { fullName: v.fullName.trim(), email: v.email.trim(), productRequested: v.productRequested },
    identity: { dateOfBirth: opt(v.dateOfBirth), nationality: opt(v.nationality), directors: [] },
    address: { line1: v.line1.trim(), city: v.city.trim(), postcode: v.postcode.trim(), country: v.country.trim() },
    employment: {
      status: v.employmentStatus,
      employerOrCompany: opt(v.employer),
      annualIncomeBand: v.incomeBand,
      sourceOfFunds: opt(v.sourceOfFunds),
    },
    documents: docs.map((d, i) => ({
      id: `doc_${i + 1}`,
      type: d.type,
      number: opt(d.number === "SYN-" ? "" : d.number),
      issuedOn: opt(d.issuedOn),
      expiresOn: opt(d.expiresOn),
      extracted: { fullName: opt(d.fullName), dateOfBirth: opt(d.dateOfBirth), addressLine: opt(d.addressLine) },
    })),
    riskIndicators: {
      selfDeclaredPep: v.selfDeclaredPep,
      cashIntensive: v.cashIntensive,
      expectedMonthlyVolumeGbp: v.expectedMonthlyVolumeGbp ? Number(v.expectedMonthlyVolumeGbp) : undefined,
      adverseMediaNote: opt(v.adverseMediaNote),
    },
  });

  const submit = () => {
    const parsed = OnboardingCase.safeParse(build());
    if (!parsed.success) {
      setErrors(Object.fromEntries(issuesToPaths(parsed.error.issues).map((i) => [i.path, i.message])));
      return;
    }
    setErrors({});
    create.mutate(parsed.data, {
      onSuccess: (c) => {
        onDone();
        router.push(`/cases/${c.id}`);
      },
    });
  };

  const field = (label: string, path: string, k: keyof typeof initial, props: { type?: string; placeholder?: string } = {}) => (
    <Field label={label} path={path} error={errors[path]}>
      <Input
        id={path}
        className="h-8"
        value={String(v[k])}
        onChange={(e) => set(k)(e.target.value)}
        aria-invalid={!!errors[path]}
        aria-describedby={errors[path] ? `${path}-err` : undefined}
        {...props}
      />
    </Field>
  );
  const select = (label: string, path: string, k: keyof typeof initial, options: string[]) => (
    <Field label={label} path={path} error={errors[path]}>
      <Select value={String(v[k])} onValueChange={set(k)}>
        <SelectTrigger id={path} size="sm" className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>{options.map((o) => <SelectItem key={o} value={o}>{o.includes("_") || o === o.toUpperCase() && o.length > 3 ? humanise(o) : o}</SelectItem>)}</SelectContent>
      </Select>
    </Field>
  );

  return (
    <div className="flex flex-col gap-8">
      <FormSection title="Profile">
        {field("Reference", "reference", "reference", { placeholder: "CASE-2001" })}
        {select("Customer type", "customerType", "customerType", ["INDIVIDUAL", "BUSINESS"])}
        {field("Full name or company", "profile.fullName", "fullName")}
        {field("Email", "profile.email", "email", { placeholder: "name@example.test" })}
        {select("Product", "profile.productRequested", "productRequested", ["CURRENT_ACCOUNT", "BUSINESS_ACCOUNT", "SAVINGS"])}
      </FormSection>
      <FormSection title="Identity">
        {field("Date of birth", "identity.dateOfBirth", "dateOfBirth", { type: "date" })}
        {field("Nationality (XA–XZ)", "identity.nationality", "nationality")}
      </FormSection>
      <FormSection title="Address">
        {field("Line 1", "address.line1", "line1")}
        {field("City", "address.city", "city")}
        {field("Postcode", "address.postcode", "postcode")}
        {field("Country (XA–XZ)", "address.country", "country")}
      </FormSection>
      <FormSection title="Employment">
        {select("Status", "employment.status", "employmentStatus", ["EMPLOYED", "SELF_EMPLOYED", "UNEMPLOYED", "RETIRED", "STUDENT", "N/A"])}
        {field("Employer or company", "employment.employerOrCompany", "employer")}
        {select("Annual income", "employment.annualIncomeBand", "incomeBand", ["<25K", "25-50K", "50-100K", "100-250K", ">250K"])}
        {field("Source of funds", "employment.sourceOfFunds", "sourceOfFunds")}
      </FormSection>

      <section>
        <div className="mb-3 flex items-center justify-between border-t pt-4">
          <h3 className="text-sm font-semibold">Documents</h3>
          <Button type="button" size="sm" variant="outline" onClick={() => setDocs((d) => [...d, emptyDoc()])}>
            <Plus strokeWidth={1.75} /> Add document
          </Button>
        </div>
        <div className="flex flex-col gap-4">
          {docs.map((d, i) => {
            const up = (k: keyof Doc) => (val: string) => setDocs((all) => all.map((x, j) => (j === i ? { ...x, [k]: val } : x)));
            const p = `documents[${i}]`;
            return (
              <div key={i} className="grid grid-cols-2 gap-x-4 gap-y-3 border-l-2 pl-3">
                <Field label={`Document ${i + 1} type`} path={`${p}.type`} error={errors[`${p}.type`]}>
                  <Select value={d.type} onValueChange={up("type")}>
                    <SelectTrigger size="sm" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{DocumentType.options.map((o) => <SelectItem key={o} value={o}>{humanise(o)}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
                <div className="flex items-end justify-end">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove document ${i + 1}`} onClick={() => setDocs((all) => all.filter((_, j) => j !== i))}>
                    <Trash2 strokeWidth={1.75} />
                  </Button>
                </div>
                {(
                  [
                    ["Number", "number", "text"],
                    ["Issued on", "issuedOn", "date"],
                    ["Expires on", "expiresOn", "date"],
                    ["Name on document", "fullName", "text"],
                    ["Date of birth on document", "dateOfBirth", "date"],
                    ["Address on document", "addressLine", "text"],
                  ] as const
                ).map(([label, k, type]) => {
                  const path = k === "number" || k === "issuedOn" || k === "expiresOn" ? `${p}.${k}` : `${p}.extracted.${k}`;
                  return (
                    <Field key={k} label={label} path={path} error={errors[path]}>
                      <Input id={path} type={type} className="h-8" value={d[k]} onChange={(e) => up(k)(e.target.value)} aria-invalid={!!errors[path]} aria-describedby={errors[path] ? `${path}-err` : undefined} />
                    </Field>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>

      <FormSection title="Risk indicators">
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={v.selfDeclaredPep} onCheckedChange={(c) => set("selfDeclaredPep")(c === true)} /> Self-declared PEP</label>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={v.cashIntensive} onCheckedChange={(c) => set("cashIntensive")(c === true)} /> Cash-intensive activity</label>
        {field("Expected monthly volume (GBP)", "riskIndicators.expectedMonthlyVolumeGbp", "expectedMonthlyVolumeGbp", { type: "number" })}
        {field("Adverse media note", "riskIndicators.adverseMediaNote", "adverseMediaNote")}
      </FormSection>

      {Object.keys(errors).length > 0 && <InlineAlert tone="reject">Fix {Object.keys(errors).length} highlighted {Object.keys(errors).length === 1 ? "field" : "fields"} to create the case.</InlineAlert>}
      {create.error && (
        <InlineAlert tone="reject">{create.error instanceof ApiClientError ? create.error.message : "The case could not be created."}</InlineAlert>
      )}
      <div className="flex justify-end">
        <Button onClick={submit} disabled={create.isPending}>Create case</Button>
      </div>
    </div>
  );
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t pt-4 first:border-t-0 first:pt-0">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <div className="grid grid-cols-2 gap-x-4 gap-y-4">{children}</div>
    </section>
  );
}

function Field({ label, path, error, children }: { label: string; path: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={path} className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
      {error && <p id={`${path}-err`} className="text-xs text-reject">{error}</p>}
    </div>
  );
}
