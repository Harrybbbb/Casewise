"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AppConfigDto, AutonomyMode, DecisionBody, DecisionDto, QueueItem, ReviewDetail, ReviewEventDto } from "@reviewer/contracts";
import { api } from "@/lib/api/client";

const RUNNING = ["QUEUED", "RUNNING", "RECOMMENDED"];

export function useReview(reviewId: string | undefined) {
  return useQuery({
    queryKey: ["reviews", reviewId],
    queryFn: () => api<ReviewDetail>(`/reviews/${reviewId}`),
    enabled: !!reviewId,
    // poll every 750 ms while the review is still running
    refetchInterval: (q) => (q.state.data && RUNNING.includes(q.state.data.status) ? 750 : false),
  });
}

export function useStartReview(caseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (autonomyMode: AutonomyMode) =>
      api<{ reviewId: string }>(`/cases/${caseId}/reviews`, { method: "POST", json: { autonomyMode } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cases"] }),
  });
}

export function useRecordDecision(reviewId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: DecisionBody) => api<DecisionDto>(`/reviews/${reviewId}/decision`, { method: "POST", json: body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["reviews", reviewId] });
      void qc.invalidateQueries({ queryKey: ["queue"] });
      void qc.invalidateQueries({ queryKey: ["cases"] });
    },
  });
}

export function useQueue() {
  return useQuery({ queryKey: ["queue"], queryFn: () => api<QueueItem[]>("/queue"), refetchInterval: 5000 });
}

export function useAppConfig() {
  return useQuery({ queryKey: ["config"], queryFn: () => api<AppConfigDto>("/config"), staleTime: 60_000 });
}

export interface AuditItem extends ReviewEventDto {
  caseRef: string;
}
export function useAudit(filter: { type?: string; actor?: string }) {
  const params = new URLSearchParams(Object.entries(filter).filter(([, v]) => v) as [string, string][]);
  return useQuery({
    queryKey: ["audit", Object.fromEntries(params)],
    queryFn: () => api<{ items: AuditItem[]; nextCursor: string | null }>(`/audit?${params}`),
    refetchInterval: 5000,
  });
}
