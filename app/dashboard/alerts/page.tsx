import { AlertsPanel } from "@/components/inventory/alerts-panel";
import { requirePagePermission } from "@/lib/auth/pageAccess";

export default async function AlertsPage() {
  await requirePagePermission("viewAlerts");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl">Alerts</h1>
        <p className="mt-2 text-ink/70">
          Low-stock conditions are opened during writes and repairable through an explicit reconciliation flow.
        </p>
      </div>
      <AlertsPanel />
    </div>
  );
}
