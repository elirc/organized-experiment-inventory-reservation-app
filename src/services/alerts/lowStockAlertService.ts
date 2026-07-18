/**
 * Applies low-stock alert lifecycle rules for a single product after stock
 * changes. inventoryService.ts, reservationService.ts, and alert sweep logic
 * call this service. A junior engineer often opens alerts but forgets to close
 * them when stock recovers, which makes operational dashboards untrustworthy.
 */

import { AlertStatus, AuditAction, type Product } from "@prisma/client";

import type { DbClient } from "@/lib/prisma/types";
import { alertRepository } from "@/repositories/alertRepository";
import { auditLogRepository } from "@/repositories/auditLogRepository";

function buildAlertMessage(product: Product) {
  const availableQuantity = product.onHandQuantity - product.reservedQuantity;
  return `${product.name} is at ${availableQuantity} available units, at or below the reorder point of ${product.reorderPoint}.`;
}

export async function syncLowStockAlertForProduct(
  product: Product,
  actorUserId?: string,
  client?: DbClient,
) {
  const availableQuantity = product.onHandQuantity - product.reservedQuantity;
  const now = new Date();
  const existingAlert = await alertRepository.findByProductId(product.id, client);

  if (availableQuantity <= product.reorderPoint) {
    // ⚠️ SENIOR NOTE: Alert math is based on available stock, not on-hand stock;
    // reserved units still reduce what the store can safely promise next.
    const alert = await alertRepository.upsertByProductId(
      product.id,
      {
        status: AlertStatus.OPEN,
        message: buildAlertMessage(product),
        openedAt: existingAlert?.openedAt ?? now,
        resolvedAt: null,
        lastSeenAt: now,
      },
      client,
    );

    if (existingAlert?.status !== AlertStatus.OPEN) {
      await auditLogRepository.create({
        actorUserId,
        action: AuditAction.ALERT_OPENED,
        entityType: "InventoryAlert",
        entityId: alert.id,
        summary: `Low-stock alert opened for ${product.sku}`,
      }, client);
    }

    return alert;
  }

  const alert = await alertRepository.upsertByProductId(
    product.id,
    {
      status: AlertStatus.RESOLVED,
      message: `${product.name} recovered above the reorder point.`,
      openedAt: existingAlert?.openedAt ?? null,
      resolvedAt: now,
      lastSeenAt: now,
    },
    client,
  );

  if (existingAlert?.status === AlertStatus.OPEN) {
    await auditLogRepository.create({
      actorUserId,
      action: AuditAction.ALERT_RESOLVED,
      entityType: "InventoryAlert",
      entityId: alert.id,
      summary: `Low-stock alert resolved for ${product.sku}`,
    }, client);
  }

  return alert;
}
