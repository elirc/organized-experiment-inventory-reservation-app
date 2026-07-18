"use client";

/**
 * React Query hooks for reservation workflows.
 * Reservation components call these hooks, which target REST endpoints owned by
 * the reservation service layer. A junior engineer often mutates one list view
 * but forgets to invalidate inventory and alerts that changed indirectly.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/http/client";
import type { ReservationDto } from "@/types/api";

type ReservationLinePayload = {
  productId: string;
  quantity: number;
};

type CreateReservationPayload = {
  customerName: string;
  customerEmail?: string;
  notes?: string;
  expiresAt: string;
  lines: ReservationLinePayload[];
};

type LifecyclePayload = {
  reason?: string;
};

export function useReservations() {
  return useQuery({
    queryKey: ["reservations"],
    queryFn: () => apiFetch<ReservationDto[]>("/api/reservations"),
  });
}

export function useCreateReservation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateReservationPayload) =>
      apiFetch<ReservationDto>("/api/reservations", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["reservations"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },
  });
}

export function useReleaseReservation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ reservationId, payload }: { reservationId: string; payload: LifecyclePayload }) =>
      apiFetch<ReservationDto>(`/api/reservations/${reservationId}/release`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["reservations"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },
  });
}

export function useCompleteReservation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ reservationId, payload }: { reservationId: string; payload: LifecyclePayload }) =>
      apiFetch<ReservationDto>(`/api/reservations/${reservationId}/complete`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["reservations"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },
  });
}
