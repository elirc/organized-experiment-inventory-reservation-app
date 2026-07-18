/**
 * Releases a reservation and returns stock to availability.
 * Reservation lifecycle buttons call this route, which checks elevated
 * permissions, validates the reason payload, and delegates to the service. A
 * junior engineer often forgets release is a state transition, not a delete.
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
    return reservationService.releaseReservation(reservationId, input, context.actor);
  });
}
