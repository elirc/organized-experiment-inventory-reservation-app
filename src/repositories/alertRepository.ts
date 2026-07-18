/**
 * Stores the current low-stock alert state per product.
 * alert services call these methods from stock-changing workflows and the alert
 * reconciliation job. A junior engineer often treats alerts as view-only data
 * and forgets they also need lifecycle transitions and persistence rules.
 */

import type { AlertStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma/client";
import type { DbClient } from "@/lib/prisma/types";

function getClient(client?: DbClient) {
  return client ?? prisma;
}

export const alertRepository = {
  list() {
    return prisma.inventoryAlert.findMany({
      include: {
        product: true,
      },
      orderBy: [
        { status: "asc" },
        { updatedAt: "desc" },
      ],
    });
  },
  findByProductId(productId: string, client?: DbClient) {
    return getClient(client).inventoryAlert.findUnique({
      where: { productId },
      include: {
        product: true,
      },
    });
  },
  upsertByProductId(
    productId: string,
    data: {
      status: AlertStatus;
      message: string;
      openedAt?: Date | null;
      resolvedAt?: Date | null;
      lastSeenAt: Date;
    },
    client?: DbClient,
  ) {
    // ⚠️ SENIOR NOTE: One current alert row per product keeps the dashboard and
    // repair job simple; history belongs in audit logs, not duplicate alert rows.
    return getClient(client).inventoryAlert.upsert({
      where: { productId },
      update: data,
      create: {
        productId,
        ...data,
      },
      include: {
        product: true,
      },
    });
  },
};
