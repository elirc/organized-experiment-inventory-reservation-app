"use client";

/**
 * React Query hooks for listing and mutating products from operational screens.
 * UI components call these hooks instead of firing fetches directly, which keeps
 * mutation invalidation and loading state consistent. A junior engineer often
 * duplicates fetch logic in components and forgets to refresh dependent views.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/http/client";
import type { ProductDto } from "@/types/api";

type ProductPayload = {
  sku?: string;
  name?: string;
  description?: string | null;
  onHandQuantity?: number;
  reorderPoint?: number;
  isActive?: boolean;
};

export function useProducts() {
  return useQuery({
    queryKey: ["products"],
    queryFn: () => apiFetch<ProductDto[]>("/api/inventory/products"),
  });
}

export function useCreateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (
      payload: Required<Pick<ProductPayload, "sku" | "name" | "onHandQuantity" | "reorderPoint">> &
        ProductPayload,
    ) =>
      apiFetch<ProductDto>("/api/inventory/products", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ productId, payload }: { productId: string; payload: ProductPayload }) =>
      apiFetch<ProductDto>(`/api/inventory/products/${productId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },
  });
}
