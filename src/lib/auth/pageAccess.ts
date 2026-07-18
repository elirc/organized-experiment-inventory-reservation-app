/**
 * Enforces auth and permissions for server-rendered pages before UI is rendered.
 * app/dashboard/* pages call these helpers, which reuse the same session and
 * permission rules as API routes. A junior engineer often protects the API but
 * forgets to hide privileged pages or navigation from unauthorized users.
 */

import { redirect } from "next/navigation";

import { requireSessionUser } from "@/lib/auth/session";
import { hasPermission, type AppPermission } from "@/lib/permissions/roles";

export async function requirePageUser() {
  try {
    return await requireSessionUser();
  } catch {
    redirect("/login");
  }
}

export async function requirePagePermission(permission: AppPermission) {
  const actor = await requirePageUser();

  if (!hasPermission(actor.role, permission)) {
    redirect("/dashboard");
  }

  return actor;
}
