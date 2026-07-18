/**
 * Coordinates alert reads and the reconciliation job that re-evaluates every
 * product's low-stock state. Alert routes call this service, which in turn calls
 * repositories and lowStockAlertService. A junior engineer often relies only on
 * write-time hooks and forgets a repair path for drift or manual DB changes.
 */

import { AuditAction } from "@prisma/client";

import { prisma } from "@/lib/prisma/client";
import type { AlertReconcileInput } from "@/lib/validation/alertSchemas";
import { alertRepository } from "@/repositories/alertRepository";
import { auditLogRepository } from "@/repositories/auditLogRepository";
import { productRepository } from "@/repositories/productRepository";
import { syncLowStockAlertForProduct } from "@/services/alerts/lowStockAlertService";
import type { RequestActor } from "@/types/auth";

export const alertService = {
  async listAlerts() {
    const alerts = await alertRepository.list();

    return alerts.map((alert) => ({
      id: alert.id,
      status: alert.status,
      message: alert.message,
      openedAt: alert.openedAt,
      resolvedAt: alert.resolvedAt,
      lastSeenAt: alert.lastSeenAt,
      product: {
        id: alert.product.id,
        sku: alert.product.sku,
        name: alert.product.name,
        onHandQuantity: alert.product.onHandQuantity,
        reservedQuantity: alert.product.reservedQuantity,
        reorderPoint: alert.product.reorderPoint,
        availableQuantity: alert.product.onHandQuantity - alert.product.reservedQuantity,
      },
    }));
  },
  async reconcileAlerts(input: AlertReconcileInput, actor: RequestActor) {
    const alerts = await prisma.$transaction(
      async (tx) => {
        // ⚠️ SENIOR NOTE: Loading products inside the transaction avoids running
        // a "repair" job against a stale snapshot while writes are in flight.
        const products = await productRepository.list({}, tx);
        const nextAlerts = [];

        for (const product of products) {
          nextAlerts.push(await syncLowStockAlertForProduct(product, actor.id, tx));
        }

        await auditLogRepository.create({
          actorUserId: actor.id,
          action: AuditAction.ALERT_RECONCILED,
          entityType: "InventoryAlert",
          entityId: "reconcile-job",
          summary: `Manual low-stock reconciliation executed${input.force ? " with force flag" : ""}`,
          metadata: {
            productCount: products.length,
          },
        }, tx);

        return nextAlerts;
      },
    );

    return {
      reconciledCount: alerts.length,
      alerts,
    };
  },
};
