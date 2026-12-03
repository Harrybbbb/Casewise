"use client";
import { Fragment, type ReactNode, useState } from "react";
import { Check, Copy } from "lucide-react";

function render(value: unknown, indent = 0): ReactNode {
  const pad = "  ".repeat(indent);
  if (value === null || typeof value !== "object") {
    return <span className="text-muted-foreground">{JSON.stringify(value)}</span>;
  }
  const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value);
  if (entries.length === 0) return <span className="text-muted-foreground">{Array.isArray(value) ? "[]" : "{}"}</span>;
  return (
    <>
      {Array.isArray(value) ? "[" : "{"}
      {"\n"}
      {entries.map(([k, v], i) => (
        <Fragment key={k}>
          {pad}  {!Array.isArray(value) && <span className="text-foreground">{JSON.stringify(k)}: </span>}
          {render(v, indent + 1)}
          {i < entries.length - 1 ? "," : ""}
          {"\n"}
        </Fragment>
      ))}
      {pad}
      {Array.isArray(value) ? "]" : "}"}
    </>
  );
}

/** Raw typed output. Keys in foreground, values muted; no syntax-colour rainbow. */
export function JsonViewer({ value, label = "JSON" }: { value: unknown; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative rounded-md bg-muted">
      <button
        type="button"
        aria-label={`Copy ${label}`}
        className="absolute top-2 right-2 rounded-sm p-1 text-muted-foreground hover:text-foreground"
        onClick={() => {
          void navigator.clipboard?.writeText(JSON.stringify(value, null, 2));
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </button>
      <pre className="max-h-80 overflow-auto p-3 pr-9 font-mono text-xs leading-[18px] whitespace-pre">{render(value)}</pre>
    </div>
  );
}
