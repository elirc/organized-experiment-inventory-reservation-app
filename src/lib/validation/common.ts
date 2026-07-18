import { z } from "zod";

export const cuidSchema = z.string().cuid();

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
