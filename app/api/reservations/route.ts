/**
 * Lists reservations visible to the actor and creates new stock holds.
 * Reservation dashboards call this route, which applies permission checks,
 * validates payloads, and delegates to reservationService. A junior engineer
 * often forgets list endpoints need visibility scoping just as much as writes do.
 */

import { buildRequestContext } from "@/lib/http/request-context";
import { parseJsonBody, withRouteHandler } from "@/lib/http/route-helpers";
import { createReservationSchema } from "@/lib/validation/reservationSchemas";
import { reservationService } from "@/services/reservationService";

export async function GET() {
  return withRouteHandler(async () => {
    const context = await buildRequestContext("viewReservation");
    return reservationService.listReservations(context.actor);
  });
}

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const context = await buildRequestContext("createReservation");
    const input = await parseJsonBody(request, createReservationSchema);
    return reservationService.createReservation(input, context.actor);
  });
}
