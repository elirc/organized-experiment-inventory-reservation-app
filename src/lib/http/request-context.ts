/**
 * Builds an authenticated request context and enforces permission checks before
 * a route touches domain services. app/api/* handlers call this utility, which
 * reads session state and checks src/lib/permissions/roles.ts. A junior engineer
 * often checks roles after reading or mutating data, which is too late.
 */

import { AuthorizationError } from "@/lib/http/errors";
import { requireSessionUser } from "@/lib/auth/session";
import { hasPermission, type AppPermission } from "@/lib/permissions/roles";

export type RequestContext = {
  actor: Awaited<ReturnType<typeof requireSessionUser>>;
};

export async function buildRequestContext(permission: AppPermission): Promise<RequestContext> {
  const actor = await requireSessionUser();

  // ⚠️ SENIOR NOTE: Permission checks happen before any repository access so a
  // rejected caller cannot learn resource existence through timing or errors.
  if (!hasPermission(actor.role, permission)) {
    throw new AuthorizationError();
  }

  return { actor };
}
