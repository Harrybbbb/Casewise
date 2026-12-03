import type { ValidationIssue } from "@reviewer/contracts";

export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId: string | null,
    readonly details?: ValidationIssue[] | unknown,
  ) {
    super(message);
  }
}

/** Same-origin fetch to /v1/* (rewritten to the API by Next.js). Errors use the API envelope. */
export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(`/v1${path}`, {
    ...rest,
    headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: "no-store",
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const e = body?.error;
    throw new ApiClientError(
      res.status,
      e?.code ?? "INTERNAL",
      e?.message ?? `Request failed (${res.status})`,
      e?.requestId ?? res.headers.get("x-request-id"),
      e?.details,
    );
  }
  return body as T;
}
