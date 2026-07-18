/**
 * Encapsulates product reads and writes so inventory services can reason in
 * domain terms instead of Prisma query syntax. inventoryService.ts and
 * reservationService.ts call this repository. A junior engineer often updates
 * stock counters in multiple files and loses the single source of truth.
 */

import type { Product } from "@prisma/client";

import { prisma } from "@/lib/prisma/client";
import type { DbClient } from "@/lib/prisma/types";

type ProductFilters = {
  activeOnly?: boolean;
};

function getClient(client?: DbClient) {
  return client ?? prisma;
}

export const productRepository = {
  list(filters: ProductFilters = {}, client?: DbClient) {
    return getClient(client).product.findMany({
      where: filters.activeOnly ? { isActive: true } : undefined,
      orderBy: { name: "asc" },
    });
  },
  findById(id: string, client?: DbClient) {
    return getClient(client).product.findUnique({
      where: { id },
    });
  },
  findByIds(ids: string[], client?: DbClient) {
    return getClient(client).product.findMany({
      where: {
        id: {
          in: ids,
        },
      },
      orderBy: { name: "asc" },
    });
  },
  create(data: {
    sku: string;
    name: string;
    description?: string | null;
    onHandQuantity: number;
    reorderPoint: number;
    isActive: boolean;
  }, client?: DbClient) {
    return getClient(client).product.create({
      data,
    });
  },
  update(id: string, data: Partial<Pick<Product, "name" | "description" | "onHandQuantity" | "reorderPoint" | "isActive">>, client?: DbClient) {
    return getClient(client).product.update({
      where: { id },
      data,
    });
  },
  adjustReservedQuantity(id: string, delta: number, client?: DbClient) {
    // ⚠️ SENIOR NOTE: Repositories do not enforce business invariants here; the
    // service must validate deltas before calling this low-level counter update.
    return getClient(client).product.update({
      where: { id },
      data: {
        reservedQuantity: {
          increment: delta,
        },
      },
    });
  },
  adjustOnHandAndReserved(id: string, soldQuantity: number, client?: DbClient) {
    return getClient(client).product.update({
      where: { id },
      data: {
        onHandQuantity: {
          decrement: soldQuantity,
        },
        reservedQuantity: {
          decrement: soldQuantity,
        },
      },
    });
  },
};
