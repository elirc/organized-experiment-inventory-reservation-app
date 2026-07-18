/**
 * Runs a manual low-stock reconciliation sweep across products.
 * The alerts dashboard posts here, this route verifies elevated permissions,
 * parses the request, and calls alertService.reconcileAlerts(). A junior
 * engineer often leaves repair jobs outside the app, making them invisible.
 */

import { buildRequestContext } from "@/lib/http/request-context";
import { parseJsonBody, withRouteHandler } from "@/lib/http/route-helpers";
import { alertReconcileSchema } from "@/lib/validation/alertSchemas";
import { alertService } from "@/services/alertService";

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const context = await buildRequestContext("reconcileAlerts");
    const input = await parseJsonBody(request, alertReconcileSchema);
    return alertService.reconcileAlerts(input, context.actor);
  });
}
