import { createHash } from "node:crypto";

/** Canonical JSON: keys sorted recursively, so equal objects hash equally. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}
function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort()
        .map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}
export function sha256(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

/** Lowercase, strip diacritics, collapse whitespace. Keeps hyphens (a hyphen change is a variant, not a match). */
export function normaliseName(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\- ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function nameTokens(s: string): Set<string> {
  return new Set(normaliseName(s).split(/[\s-]+/).filter(Boolean));
}
/** Jaccard similarity on name tokens. */
export function tokenSetSimilarity(a: string, b: string): number {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}
export function normaliseAddress(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}
export function daysBetween(fromIso: string, to: Date): number {
  return Math.floor((to.getTime() - new Date(`${fromIso}T00:00:00Z`).getTime()) / 86_400_000);
}
export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
/** Tiny deterministic hash for simulated latency. */
export function smallHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export class FindingIds {
  private counts = new Map<string, number>();
  constructor(private agentId: string) {}
  next(code: string): string {
    const n = (this.counts.get(code) ?? 0) + 1;
    this.counts.set(code, n);
    return `${this.agentId}:${code}:${n}`;
  }
}
