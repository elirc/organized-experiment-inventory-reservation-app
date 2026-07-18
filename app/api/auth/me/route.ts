/**
 * Returns the currently authenticated session user for client hooks and layouts.
 * Client hooks call this endpoint, which rehydrates the session from the cookie.
 * A junior engineer often trusts client memory instead of re-verifying auth.
 */

import { requireSessionUser } from "@/lib/auth/session";
import { withRouteHandler } from "@/lib/http/route-helpers";

export async function GET() {
  return withRouteHandler(async () => requireSessionUser());
}
