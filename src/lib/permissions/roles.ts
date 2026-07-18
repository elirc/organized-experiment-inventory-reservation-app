/**
 * Centralizes what each role can do so route handlers and UI code do not invent
 * their own permission logic. Auth helpers and services call these utilities,
 * and tests assert them directly. A junior engineer often hardcodes role strings
 * inside routes, which makes security review almost impossible.
 */

import type { UserRole } from "@prisma/client";

export const permissions = {
  viewInventory: ["OWNER", "MANAGER", "CLERK"] satisfies UserRole[],
  manageInventory: ["OWNER", "MANAGER"] satisfies UserRole[],
  viewAlerts: ["OWNER", "MANAGER"] satisfies UserRole[],
  reconcileAlerts: ["OWNER", "MANAGER"] satisfies UserRole[],
  createReservation: ["OWNER", "MANAGER", "CLERK"] satisfies UserRole[],
  viewReservation: ["OWNER", "MANAGER", "CLERK"] satisfies UserRole[],
  manageReservationLifecycle: ["OWNER", "MANAGER"] satisfies UserRole[],
} as const;

export type AppPermission = keyof typeof permissions;

export function hasPermission(role: UserRole, permission: AppPermission) {
  // ⚠️ SENIOR NOTE: When a new permission is added, the default-safe behavior is
  // to omit roles until the exact access policy has been reviewed explicitly.
  return permissions[permission].includes(role);
}

export function canViewAllReservations(role: UserRole) {
  return role === "OWNER" || role === "MANAGER";
}
