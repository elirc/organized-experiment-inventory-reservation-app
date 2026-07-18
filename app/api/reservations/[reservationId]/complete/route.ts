/**
 * Completes a reservation and converts the hold into an inventory sale.
 * Reservation lifecycle buttons call this route, which uses the same validated
 * transition pattern as release. A junior engineer often decrements stock here
 * without also clearing the reserved counter and closing the lifecycle properly.
 */

import { buildRequestContext } from "@/lib/http/request-context";
import { parseJsonBody, withRouteHandler } from "@/lib/http/route-helpers";
import { reservationLifecycleSchema } from "@/lib/validation/reservationSchemas";
import { reservationService } from "@/services/reservationService";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ reservationId: string }> },
) {
  return withRouteHandler(async () => {
    const context = await buildRequestContext("manageReservationLifecycle");
    const input = await parseJsonBody(request, reservationLifecycleSchema);
    const { reservationId } = await params;
    return reservationService.completeReservation(reservationId, input, context.actor);
  });
}
