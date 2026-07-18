/**
 * Defines the auth input boundary before any session or user lookup runs.
 * app/api/auth/login/route.ts parses incoming payloads with this schema and
 * authService.login() depends on the normalized result. A junior engineer often
 * skips validation for login forms because the shape "looks simple."
 */

import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email(),
  // ⚠️ SENIOR NOTE: Password length validation is not security by itself; real
  // strength and breach checks would live at account creation or reset time.
  password: z.string().min(8).max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;
