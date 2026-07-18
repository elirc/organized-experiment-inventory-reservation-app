/**
 * Reads a single reservation using the same visibility rules as the list view.
 * Detail-style clients call this route, which refuses to reveal another clerk's
 * reservation existence. A junior engineer often secures list views but not IDs.
 */

import { buildRequestContext } from "@/lib/http/request-context";
import { withRouteHandler } from "@/lib/http/route-helpers";
import { reservationService } from "@/services/reservationService";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ reservationId: string }> },
) {
  return withRouteHandler(async () => {
    const context = await buildRequestContext("viewReservation");
    const { reservationId } = await params;
    return reservationService.getReservation(reservationId, context.actor);
  });
}
