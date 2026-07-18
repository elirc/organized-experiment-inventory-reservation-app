/**
 * Owns product CRUD and stock-rule enforcement before data is persisted.
 * Inventory API routes call this service, which uses the product repository,
 * audit repository, and low-stock alert sync service. A junior engineer often
 * lets product updates bypass reservation constraints and creates stock drift.
 */

import { AuditAction, Prisma, type Product } from "@prisma/client";

import { ConflictError, NotFoundError } from "@/lib/http/errors";
import { prisma } from "@/lib/prisma/client";
import type { CreateProductInput, UpdateProductInput } from "@/lib/validation/productSchemas";
import { auditLogRepository } from "@/repositories/auditLogRepository";
import { productRepository } from "@/repositories/productRepository";
import { syncLowStockAlertForProduct } from "@/services/alerts/lowStockAlertService";
import type { RequestActor } from "@/types/auth";

function mapProduct(product: Product) {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    description: product.description,
    onHandQuantity: product.onHandQuantity,
    reservedQuantity: product.reservedQuantity,
    reorderPoint: product.reorderPoint,
    availableQuantity: product.onHandQuantity - product.reservedQuantity,
    isActive: product.isActive,
    updatedAt: product.updatedAt,
  };
}

export const inventoryService = {
  async listProducts() {
    const products = await productRepository.list();
    return products.map(mapProduct);
  },
  async createProduct(input: CreateProductInput, actor: RequestActor) {
    return prisma.$transaction(
      async (tx) => {
        const product = await productRepository.create(input, tx);
        await syncLowStockAlertForProduct(product, actor.id, tx);
        await auditLogRepository.create({
          actorUserId: actor.id,
          action: AuditAction.PRODUCT_CREATED,
          entityType: "Product",
          entityId: product.id,
          summary: `Created product ${product.sku}`,
        }, tx);

        return mapProduct(product);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  },
  async updateProduct(productId: string, input: UpdateProductInput, actor: RequestActor) {
    return prisma.$transaction(
      async (tx) => {
        const existingProduct = await productRepository.findById(productId, tx);

        if (!existingProduct) {
          throw new NotFoundError("Product not found");
        }

        if (
          typeof input.onHandQuantity === "number" &&
          input.onHandQuantity < existingProduct.reservedQuantity
        ) {
          throw new ConflictError(
            "On-hand quantity cannot drop below the currently reserved quantity",
            {
              reservedQuantity: existingProduct.reservedQuantity,
            },
          );
        }

        // ⚠️ SENIOR NOTE: Updating stock outside this transaction would let a
        // concurrent reservation observe stale availability and oversell stock.
        const product = await productRepository.update(productId, input, tx);
        await syncLowStockAlertForProduct(product, actor.id, tx);
        await auditLogRepository.create({
          actorUserId: actor.id,
          action: AuditAction.PRODUCT_ADJUSTED,
          entityType: "Product",
          entityId: product.id,
          summary: `Adjusted inventory settings for ${product.sku}`,
          metadata: input,
        }, tx);

        return mapProduct(product);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  },
};
