"use client";

/**
 * Operational alert screen for low-stock conditions and reconciliation.
 * The alerts page renders this component, which calls the alert hooks and
 * reflects alert status transitions. A junior engineer often omits a repair
 * action, leaving dashboards helpless when stored alert state drifts.
 */

import { useAlerts, useReconcileAlerts } from "@/hooks/useAlerts";

export function AlertsPanel() {
  const { data: alerts, isLoading } = useAlerts();
  const reconcileAlerts = useReconcileAlerts();

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 rounded-3xl bg-ink p-6 text-white shadow-card md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-display text-2xl">Low-Stock Alerts</h2>
          <p className="mt-2 text-sm text-white/70">
            Alerts are updated on write operations and can also be reconciled manually.
          </p>
        </div>

        <button
          className="rounded-full bg-paper px-4 py-3 font-semibold text-ink"
          disabled={reconcileAlerts.isPending}
          onClick={() => reconcileAlerts.mutate()}
          type="button"
        >
          {reconcileAlerts.isPending ? "Reconciling..." : "Reconcile alerts"}
        </button>
      </div>

      {isLoading ? <p>Loading alerts...</p> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {alerts?.map((alert) => (
          <article key={alert.id} className="rounded-3xl bg-white p-6 shadow-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-ink/50">{alert.product.sku}</p>
                <h3 className="text-xl font-semibold">{alert.product.name}</h3>
              </div>
              <span
                className={`rounded-full px-3 py-2 text-xs font-semibold ${
                  alert.status === "OPEN"
                    ? "bg-rose-100 text-rose-700"
                    : "bg-emerald-100 text-emerald-700"
                }`}
              >
                {alert.status}
              </span>
            </div>

            <p className="mt-4 text-sm text-ink/75">{alert.message}</p>
            <div className="mt-5 grid grid-cols-3 gap-3 text-center text-sm">
              <div className="rounded-2xl bg-paper px-4 py-3">
                <p className="text-xs text-ink/60">On hand</p>
                <p className="font-semibold">{alert.product.onHandQuantity}</p>
              </div>
              <div className="rounded-2xl bg-paper px-4 py-3">
                <p className="text-xs text-ink/60">Reserved</p>
                <p className="font-semibold">{alert.product.reservedQuantity}</p>
              </div>
              <div className="rounded-2xl bg-paper px-4 py-3">
                <p className="text-xs text-ink/60">Available</p>
                <p className="font-semibold">{alert.product.availableQuantity}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
