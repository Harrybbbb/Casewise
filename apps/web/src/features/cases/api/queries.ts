"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CaseDetail, CaseListItem, OnboardingCase, SampleCaseInfo } from "@reviewer/contracts";
import { api } from "@/lib/api/client";

export const caseKeys = {
  all: ["cases"] as const,
  list: (f: Record<string, string>) => ["cases", "list", f] as const,
  detail: (id: string) => ["cases", "detail", id] as const,
  samples: ["cases", "samples"] as const,
};

export function useCases(filter: { q?: string; type?: string; status?: string }) {
  const params = new URLSearchParams(Object.entries(filter).filter(([, v]) => v) as [string, string][]);
  return useQuery({
    queryKey: caseKeys.list(Object.fromEntries(params)),
    queryFn: () => api<CaseListItem[]>(`/cases?${params}`),
    placeholderData: (prev) => prev,
  });
}

export function useCase(caseId: string) {
  return useQuery({
    queryKey: caseKeys.detail(caseId),
    queryFn: () => api<CaseDetail>(`/cases/${caseId}`),
    refetchInterval: (q) => (q.state.data?.latest && ["QUEUED", "RUNNING", "RECOMMENDED"].includes(q.state.data.latest.status) ? 1000 : false),
  });
}

export function useSamples(enabled = true) {
  return useQuery({ queryKey: caseKeys.samples, queryFn: () => api<SampleCaseInfo[]>("/cases/samples"), enabled });
}

export function useLoadSample() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reference: string) => api<{ id: string; reference: string }>(`/cases/samples/${reference}`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: caseKeys.all }),
  });
}

export function useCreateCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: OnboardingCase) => api<{ id: string; reference: string }>("/cases", { method: "POST", json: data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: caseKeys.all }),
  });
}

export function useImportCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api<{ id: string; reference: string }>("/cases/import", { method: "POST", body: form });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: caseKeys.all }),
  });
}
