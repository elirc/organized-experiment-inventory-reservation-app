/**
 * Lists low-stock alerts for users allowed to see operational risk.
 * The alerts dashboard calls this route, which verifies permissions before
 * reading alert state. A junior engineer often assumes read-only endpoints are
 * harmless and forgets they can still leak sensitive operational information.
 */

import { buildRequestContext } from "@/lib/http/request-context";
import { withRouteHandler } from "@/lib/http/route-helpers";
import { alertService } from "@/services/alertService";

export async function GET() {
  return withRouteHandler(async () => {
    await buildRequestContext("viewAlerts");
    return alertService.listAlerts();
  });
}
