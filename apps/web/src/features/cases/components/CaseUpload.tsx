"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileJson } from "lucide-react";
import { issuesToPaths, OnboardingCase, type ValidationIssue } from "@reviewer/contracts";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/feedback/InlineAlert";
import { ApiClientError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { useImportCase } from "../api/queries";

const MAX = 256 * 1024;

/** Validates client-side with the same zod schema the API uses, then uploads. */
export function CaseUpload({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const upload = useImportCase();
  const router = useRouter();

  const check = async (f: File) => {
    setFile(f);
    setIssues([]);
    setError(null);
    if (!f.name.endsWith(".json")) return setError("Only .json files are accepted.");
    if (f.size > MAX) return setError("The file is larger than 256 KB.");
    try {
      const parsed = OnboardingCase.safeParse(JSON.parse(await f.text()));
      if (!parsed.success) setIssues(issuesToPaths(parsed.error.issues));
    } catch {
      setError("The file is not valid JSON.");
    }
  };

  const ready = file && !error && issues.length === 0;
  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files[0];
          if (f) void check(f);
        }}
        className={cn("flex h-32 flex-col items-center justify-center gap-2 rounded-md border border-dashed text-[13px] text-muted-foreground transition-colors duration-[120ms]", drag && "border-info bg-info-subtle")}
      >
        <FileJson className="size-4" strokeWidth={1.75} aria-hidden />
        {file ? <span className="font-mono text-xs text-foreground">{file.name}</span> : "Drop a case JSON file here, or choose a file"}
        <span className="text-xs">Must match the case schema. Up to 256 KB.</span>
      </button>
      <input ref={input} type="file" accept=".json,application/json" className="sr-only" onChange={(e) => e.target.files?.[0] && void check(e.target.files[0])} />
      {error && <InlineAlert tone="reject">{error}</InlineAlert>}
      {issues.length > 0 && (
        <InlineAlert tone="reject">
          <p className="font-medium">{issues.length} {issues.length === 1 ? "problem" : "problems"} in the file</p>
          <ul className="mt-1 space-y-0.5">
            {issues.slice(0, 8).map((i) => (
              <li key={i.path + i.message}><span className="font-mono text-xs">{i.path}</span>: {i.message}</li>
            ))}
          </ul>
        </InlineAlert>
      )}
      {upload.error && <InlineAlert tone="reject">{upload.error instanceof ApiClientError ? upload.error.message : "Upload failed."}</InlineAlert>}
      <div className="flex justify-end">
        <Button
          disabled={!ready || upload.isPending}
          onClick={() => file && upload.mutate(file, { onSuccess: (c) => { onDone(); router.push(`/cases/${c.id}`); } })}
        >
          Upload case
        </Button>
      </div>
    </div>
  );
}
