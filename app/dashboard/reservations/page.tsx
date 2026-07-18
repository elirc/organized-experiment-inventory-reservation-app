import { ReservationPanel } from "@/components/inventory/reservation-panel";
import { requirePagePermission } from "@/lib/auth/pageAccess";

export default async function ReservationsPage() {
  await requirePagePermission("viewReservation");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl">Reservations</h1>
        <p className="mt-2 text-ink/70">
          Create holds, inspect reservation visibility rules, and move active holds through controlled transitions.
        </p>
      </div>
      <ReservationPanel />
    </div>
  );
}
