/**
 * Owns reservation visibility, creation, release, and completion rules.
 * Reservation routes call this service, which coordinates repository reads,
 * transactional stock updates, audit logging, and alert syncs. A junior engineer
 * often lets the route handler mutate product counters directly and loses the
 * ability to reason about reservation state transitions in one place.
 */

import { randomUUID } from "node:crypto";

import { AuditAction, Prisma, ReservationStatus } from "@prisma/client";

import { ConflictError, NotFoundError } from "@/lib/http/errors";
import { prisma } from "@/lib/prisma/client";
import type {
  CreateReservationInput,
  ReservationLifecycleInput,
} from "@/lib/validation/reservationSchemas";
import { auditLogRepository } from "@/repositories/auditLogRepository";
import { productRepository } from "@/repositories/productRepository";
import { reservationRepository } from "@/repositories/reservationRepository";
import { syncLowStockAlertForProduct } from "@/services/alerts/lowStockAlertService";
import type { RequestActor } from "@/types/auth";

function buildReservationCode() {
  return `RES-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function mapReservation(reservation: Awaited<ReturnType<typeof reservationRepository.findVisibleById>>) {
  if (!reservation) {
    return null;
  }

  return {
    id: reservation.id,
    code: reservation.code,
    customerName: reservation.customerName,
    customerEmail: reservation.customerEmail,
    notes: reservation.notes,
    status: reservation.status,
    expiresAt: reservation.expiresAt,
    createdAt: reservation.createdAt,
    createdBy: reservation.createdBy
      ? {
          id: reservation.createdBy.id,
          name: reservation.createdBy.name,
          email: reservation.createdBy.email,
          role: reservation.createdBy.role,
        }
      : null,
    lines: reservation.lines.map((line) => ({
      id: line.id,
      productId: line.productId,
      quantity: line.quantity,
      productSnapshotName: line.productSnapshotName,
      productSnapshotSku: line.productSnapshotSku,
      product: {
        id: line.product.id,
        sku: line.product.sku,
        name: line.product.name,
        onHandQuantity: line.product.onHandQuantity,
        reservedQuantity: line.product.reservedQuantity,
        reorderPoint: line.product.reorderPoint,
        availableQuantity: line.product.onHandQuantity - line.product.reservedQuantity,
      },
    })),
  };
}

async function getVisibleReservationOrThrow(
  reservationId: string,
  actor: RequestActor,
  client?: Prisma.TransactionClient,
) {
  const reservation = await reservationRepository.findVisibleById(reservationId, actor, client);

  if (!reservation) {
    // We intentionally return not-found instead of forbidden here so clerks
    // cannot enumerate reservation IDs they do not own.
    throw new NotFoundError("Reservation not found");
  }

  return reservation;
}

export const reservationService = {
  async listReservations(actor: RequestActor) {
    const reservations = await reservationRepository.listVisible(actor);
    return reservations.map(mapReservation);
  },
  async getReservation(reservationId: string, actor: RequestActor) {
    return mapReservation(await getVisibleReservationOrThrow(reservationId, actor));
  },
  async createReservation(input: CreateReservationInput, actor: RequestActor) {
    return prisma.$transaction(
      async (tx) => {
        const products = await productRepository.findByIds(
          input.lines.map((line) => line.productId),
          tx,
        );

        if (products.length !== input.lines.length) {
          throw new NotFoundError("One or more products could not be found");
        }

        const productsById = new Map(products.map((product) => [product.id, product]));

        for (const line of input.lines) {
          const product = productsById.get(line.productId);

          if (!product || !product.isActive) {
            throw new ConflictError("Reservations can only be created for active products");
          }

          const availableQuantity = product.onHandQuantity - product.reservedQuantity;

          if (availableQuantity < line.quantity) {
            throw new ConflictError(
              `Not enough available stock for ${product.sku}`,
              {
                requestedQuantity: line.quantity,
                availableQuantity,
              },
            );
          }
        }

        for (const line of input.lines) {
          const product = productsById.get(line.productId)!;

          // ⚠️ SENIOR NOTE: Counter updates and reservation creation must stay in
          // one serializable transaction or concurrent holds can oversubscribe stock.
          const updatedProduct = await productRepository.adjustReservedQuantity(
            product.id,
            line.quantity,
            tx,
          );

          productsById.set(product.id, updatedProduct);
        }

        const reservation = await reservationRepository.create(
          {
            code: buildReservationCode(),
            customerName: input.customerName,
            customerEmail: input.customerEmail,
            notes: input.notes,
            status: ReservationStatus.ACTIVE,
            expiresAt: input.expiresAt,
            createdByUserId: actor.id,
            lines: input.lines.map((line) => {
              const product = productsById.get(line.productId)!;

              return {
                productId: product.id,
                quantity: line.quantity,
                productSnapshotSku: product.sku,
                productSnapshotName: product.name,
              };
            }),
          },
          tx,
        );

        for (const product of productsById.values()) {
          await syncLowStockAlertForProduct(product, actor.id, tx);
        }

        await auditLogRepository.create({
          actorUserId: actor.id,
          action: AuditAction.RESERVATION_CREATED,
          entityType: "InventoryReservation",
          entityId: reservation.id,
          summary: `Created reservation ${reservation.code}`,
          metadata: {
            lineCount: reservation.lines.length,
          },
        }, tx);

        return mapReservation(reservation);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  },
  async releaseReservation(
    reservationId: string,
    input: ReservationLifecycleInput,
    actor: RequestActor,
  ) {
    return prisma.$transaction(
      async (tx) => {
        const reservation = await getVisibleReservationOrThrow(reservationId, actor, tx);

        if (reservation.status !== ReservationStatus.ACTIVE) {
          throw new ConflictError("Only active reservations can be released");
        }

        for (const line of reservation.lines) {
          const product = line.product;

          if (product.reservedQuantity < line.quantity) {
            throw new ConflictError("Reserved quantity drift detected while releasing stock");
          }

          const updatedProduct = await productRepository.adjustReservedQuantity(
            product.id,
            -line.quantity,
            tx,
          );

          await syncLowStockAlertForProduct(updatedProduct, actor.id, tx);
        }

        const reservationNote = input.reason
          ? `${reservation.notes ?? ""}\nRelease reason: ${input.reason}`.trim()
          : reservation.notes;

        const updatedReservation = await reservationRepository.updateLifecycle(
          reservation.id,
          {
            status: ReservationStatus.RELEASED,
            releasedByUserId: actor.id,
            releasedAt: new Date(),
            notes: reservationNote,
          },
          tx,
        );

        await auditLogRepository.create({
          actorUserId: actor.id,
          action: AuditAction.RESERVATION_RELEASED,
          entityType: "InventoryReservation",
          entityId: reservation.id,
          summary: `Released reservation ${reservation.code}`,
          metadata: input.reason ? { reason: input.reason } : undefined,
        }, tx);

        return mapReservation(updatedReservation);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  },
  async completeReservation(
    reservationId: string,
    input: ReservationLifecycleInput,
    actor: RequestActor,
  ) {
    return prisma.$transaction(
      async (tx) => {
        const reservation = await getVisibleReservationOrThrow(reservationId, actor, tx);

        if (reservation.status !== ReservationStatus.ACTIVE) {
          throw new ConflictError("Only active reservations can be completed");
        }

        for (const line of reservation.lines) {
          const product = line.product;

          if (product.onHandQuantity < line.quantity) {
            throw new ConflictError(
              `Product ${product.sku} no longer has enough on-hand inventory`,
            );
          }

          if (product.reservedQuantity < line.quantity) {
            throw new ConflictError("Reserved quantity drift detected while completing stock");
          }

          const updatedProduct = await productRepository.adjustOnHandAndReserved(
            product.id,
            line.quantity,
            tx,
          );

          await syncLowStockAlertForProduct(updatedProduct, actor.id, tx);
        }

        const reservationNote = input.reason
          ? `${reservation.notes ?? ""}\nCompletion note: ${input.reason}`.trim()
          : reservation.notes;

        const updatedReservation = await reservationRepository.updateLifecycle(
          reservation.id,
          {
            status: ReservationStatus.COMPLETED,
            completedByUserId: actor.id,
            completedAt: new Date(),
            notes: reservationNote,
          },
          tx,
        );

        await auditLogRepository.create({
          actorUserId: actor.id,
          action: AuditAction.RESERVATION_COMPLETED,
          entityType: "InventoryReservation",
          entityId: reservation.id,
          summary: `Completed reservation ${reservation.code}`,
          metadata: input.reason ? { reason: input.reason } : undefined,
        }, tx);

        return mapReservation(updatedReservation);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  },
};
