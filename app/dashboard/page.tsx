import Link from "next/link";

import { ProductPanel } from "@/components/inventory/product-panel";
import { ReservationPanel } from "@/components/inventory/reservation-panel";
import { requirePageUser } from "@/lib/auth/pageAccess";
import { hasPermission } from "@/lib/permissions/roles";

export default async function DashboardPage() {
  const user = await requirePageUser();

  return (
    <div className="space-y-10">
      <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-[2rem] bg-ink p-8 text-white shadow-card">
          <p className="text-sm uppercase tracking-[0.25em] text-white/60">Operations</p>
          <h1 className="mt-4 font-display text-4xl">
            Inventory holds, stock visibility, and alert recovery in one workflow.
          </h1>
          <p className="mt-4 max-w-2xl text-white/75">
            The app keeps product counters and reservation records together so reads stay fast but state transitions remain explicit and reviewable.
          </p>
        </div>

        <div className="rounded-[2rem] bg-white p-8 shadow-card">
          <p className="text-sm uppercase tracking-[0.25em] text-pine">Role summary</p>
          <h2 className="mt-4 text-2xl font-semibold text-ink">{user.role}</h2>
          <ul className="mt-4 space-y-3 text-sm text-ink/75">
            <li>All signed-in roles can view inventory.</li>
            <li>Clerks can create reservations and only see their own holds.</li>
            <li>Managers and owners can edit inventory, release holds, complete sales, and reconcile alerts.</li>
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link className="rounded-full bg-pine px-4 py-2 text-sm font-semibold text-white" href="/dashboard/inventory">
              Open inventory
            </Link>
            <Link className="rounded-full bg-sand px-4 py-2 text-sm font-semibold text-ink" href="/dashboard/reservations">
              Open reservations
            </Link>
            {hasPermission(user.role, "viewAlerts") ? (
              <Link className="rounded-full bg-ember px-4 py-2 text-sm font-semibold text-white" href="/dashboard/alerts">
                Open alerts
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <ProductPanel />
      <ReservationPanel />
    </div>
  );
}
