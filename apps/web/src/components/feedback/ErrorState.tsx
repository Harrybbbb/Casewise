"use client";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MonoId } from "@/components/data-display/MonoId";
import { ApiClientError } from "@/lib/api/client";

export function ErrorState({ error, onRetry, what = "This page" }: { error: unknown; onRetry?: () => void; what?: string }) {
  const requestId = error instanceof ApiClientError ? error.requestId : null;
  const message = error instanceof Error ? error.message : "Unknown error";
  return (
    <div role="alert" className="flex flex-col items-start gap-3 border-t py-10 text-sm">
      <p className="font-medium">{what} could not be loaded.</p>
      <p className="text-muted-foreground">{message}</p>
      {requestId && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          Request id <MonoId value={requestId} />
        </p>
      )}
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RotateCw strokeWidth={1.75} /> Try again
        </Button>
      )}
    </div>
  );
}
