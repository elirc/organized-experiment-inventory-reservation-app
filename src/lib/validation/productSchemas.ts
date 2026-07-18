/**
 * Defines trusted product payload shapes for inventory APIs and service tests.
 * Product route handlers parse request bodies with these schemas before calling
 * inventoryService functions. A junior engineer often forgets to constrain
 * numeric fields like reorder points and ends up accepting negative stock rules.
 */

import { z } from "zod";

export const createProductSchema = z.object({
  sku: z.string().trim().min(3).max(32),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(250).optional().nullable(),
  onHandQuantity: z.number().int().min(0).max(100_000),
  reorderPoint: z.number().int().min(0).max(100_000),
  isActive: z.boolean().default(true),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(250).optional().nullable(),
  onHandQuantity: z.number().int().min(0).max(100_000).optional(),
  reorderPoint: z.number().int().min(0).max(100_000).optional(),
  isActive: z.boolean().optional(),
}).refine(
  (input) => Object.keys(input).length > 0,
  // ⚠️ SENIOR NOTE: Empty patch bodies often slip through tests and can produce
  // misleading audit entries or no-op writes that look like successful changes.
  "At least one field must be updated",
);

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
