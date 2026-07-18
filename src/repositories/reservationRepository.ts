/**
 * Owns reservation persistence, including the includes needed by service and UI
 * layers. reservationService.ts and route handlers depend on this shape staying
 * consistent. A junior engineer often returns too little related data and then
 * compensates with follow-up queries that create N+1 behavior.
 */

import type { Prisma, ReservationStatus, UserRole } from "@prisma/client";

import { prisma } from "@/lib/prisma/client";
import type { DbClient } from "@/lib/prisma/types";

function getClient(client?: DbClient) {
  return client ?? prisma;
}

const reservationInclude = {
  lines: {
    include: {
      product: true,
    },
  },
  createdBy: true,
  releasedBy: true,
  completedBy: true,
} satisfies Prisma.InventoryReservationInclude;

export const reservationRepository = {
  listVisible(actor: { id: string; role: UserRole }) {
    return prisma.inventoryReservation.findMany({
      // ⚠️ SENIOR NOTE: Clerk scoping belongs in the query itself so future
      // callers cannot accidentally bypass it with an unfiltered read.
      where: actor.role === "CLERK" ? { createdByUserId: actor.id } : undefined,
      include: reservationInclude,
      orderBy: { createdAt: "desc" },
    });
  },
  findVisibleById(id: string, actor: { id: string; role: UserRole }, client?: DbClient) {
    return getClient(client).inventoryReservation.findFirst({
      where: {
        id,
        ...(actor.role === "CLERK" ? { createdByUserId: actor.id } : {}),
      },
      include: reservationInclude,
    });
  },
  create(data: {
    code: string;
    customerName: string;
    customerEmail?: string;
    notes?: string;
    status: ReservationStatus;
    expiresAt: Date;
    createdByUserId: string;
    lines: {
      productId: string;
      quantity: number;
      productSnapshotSku: string;
      productSnapshotName: string;
    }[];
  }, client?: DbClient) {
    return getClient(client).inventoryReservation.create({
      data: {
        code: data.code,
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        notes: data.notes,
        status: data.status,
        expiresAt: data.expiresAt,
        createdByUserId: data.createdByUserId,
        lines: {
          create: data.lines,
        },
      },
      include: reservationInclude,
    });
  },
  updateLifecycle(id: string, data: {
    status: ReservationStatus;
    releasedByUserId?: string;
    releasedAt?: Date;
    completedByUserId?: string;
    completedAt?: Date;
    notes?: string;
  }, client?: DbClient) {
    return getClient(client).inventoryReservation.update({
      where: { id },
      data,
      include: reservationInclude,
    });
  },
};
