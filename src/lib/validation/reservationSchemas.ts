/**
 * Defines reservation request payloads and the key state-transition inputs.
 * Reservation routes parse bodies with these schemas before invoking service
 * methods, which rely on already-sane shapes and focus on business rules. A
 * junior engineer often validates only the parent object and not each line item.
 */

import { z } from "zod";

export const reservationLineSchema = z.object({
  productId: z.string().cuid(),
  quantity: z.number().int().min(1).max(500),
});

export const createReservationSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerEmail: z.string().email().optional().or(z.literal("")).transform((value) => value || undefined),
  notes: z.string().trim().max(400).optional().or(z.literal("")).transform((value) => value || undefined),
  expiresAt: z.coerce.date(),
  lines: z.array(reservationLineSchema).min(1).max(15),
}).superRefine((value, ctx) => {
  const seenProductIds = new Set<string>();

  value.lines.forEach((line, index) => {
    if (seenProductIds.has(line.productId)) {
      ctx.addIssue({
        code: "custom",
        message: "Each product can appear only once per reservation",
        path: ["lines", index, "productId"],
      });
    }

    seenProductIds.add(line.productId);
  });

  if (value.expiresAt <= new Date()) {
    // ⚠️ SENIOR NOTE: Letting already-expired reservations in would create rows
    // that reserve stock but are operationally invalid from the first second.
    ctx.addIssue({
      code: "custom",
      message: "Reservations must expire in the future",
      path: ["expiresAt"],
    });
  }
});

export const reservationLifecycleSchema = z.object({
  reason: z.string().trim().min(5).max(240).optional(),
});

export type CreateReservationInput = z.infer<typeof createReservationSchema>;
export type ReservationLifecycleInput = z.infer<typeof reservationLifecycleSchema>;
