"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/http/client";
import type { AlertDto } from "@/types/api";

export function useAlerts() {
  return useQuery({
    queryKey: ["alerts"],
    queryFn: () => apiFetch<AlertDto[]>("/api/alerts"),
  });
}

export function useReconcileAlerts() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiFetch<{ reconciledCount: number }>("/api/alerts/reconcile", {
        method: "POST",
        body: JSON.stringify({ force: true }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["alerts"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
    },
  });
}
