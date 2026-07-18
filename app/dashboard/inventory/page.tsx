import { ProductPanel } from "@/components/inventory/product-panel";
import { requirePagePermission } from "@/lib/auth/pageAccess";

export default async function InventoryPage() {
  await requirePagePermission("viewInventory");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl">Inventory Control</h1>
        <p className="mt-2 text-ink/70">
          Product definitions, stock totals, reserved quantities, and reorder thresholds live here.
        </p>
      </div>
      <ProductPanel />
    </div>
  );
}
