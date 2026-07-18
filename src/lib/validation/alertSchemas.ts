import { z } from "zod";

export const alertReconcileSchema = z.object({
  // ⚠️ SENIOR NOTE: Keeping this input explicit leaves room for future audit-
  // relevant flags instead of adding undocumented query-string toggles later.
  force: z.boolean().default(false),
});

export type AlertReconcileInput = z.infer<typeof alertReconcileSchema>;
