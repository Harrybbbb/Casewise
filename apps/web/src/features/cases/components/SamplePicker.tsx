"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { InlineAlert } from "@/components/feedback/InlineAlert";
import { useLoadSample, useSamples } from "../api/queries";

export function SamplePicker({ onDone }: { onDone: () => void }) {
  const samples = useSamples();
  const load = useLoadSample();
  const router = useRouter();
  const [ref, setRef] = useState("CASE-1001");
  return (
    <div className="flex flex-col gap-4">
      {samples.isLoading && <Skeleton className="h-64 w-full" />}
      {samples.data && (
        <RadioGroup value={ref} onValueChange={setRef} className="gap-0" aria-label="Sample cases">
          {samples.data.map((s) => (
            <label key={s.reference} className="flex cursor-pointer items-start gap-3 border-t py-2.5 first:border-t-0 hover:bg-accent/60">
              <RadioGroupItem value={s.reference} className="mt-0.5" />
              <span className="min-w-0 text-[13px]">
                <span className="font-mono text-xs">{s.reference}</span> · <span className="font-medium">{s.applicant}</span>
                {s.loaded && <span className="text-muted-foreground"> · loaded</span>}
                <span className="block text-muted-foreground">{s.description}</span>
              </span>
            </label>
          ))}
        </RadioGroup>
      )}
      {load.error && <InlineAlert tone="reject">{(load.error as Error).message}</InlineAlert>}
      <div className="flex justify-end">
        <Button
          disabled={load.isPending}
          onClick={() =>
            load.mutate(ref, {
              onSuccess: (c) => {
                onDone();
                router.push(`/cases/${c.id}`);
              },
            })
          }
        >
          Load sample
        </Button>
      </div>
    </div>
  );
}
