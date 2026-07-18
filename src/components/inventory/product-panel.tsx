"use client";

/**
 * Inventory operations UI for listing products and creating new ones.
 * Dashboard inventory pages render this component, which consumes product hooks.
 * A junior engineer often lets forms post directly from JSX and mixes business
 * defaults, optimistic state, and rendering concerns in one giant component.
 */

import { FormEvent, useState } from "react";

import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCreateProduct, useProducts, useUpdateProduct } from "@/hooks/useProducts";

export function ProductPanel() {
  const { data: user } = useCurrentUser();
  const { data: products, isLoading } = useProducts();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();

  const [formState, setFormState] = useState({
    sku: "",
    name: "",
    description: "",
    onHandQuantity: 0,
    reorderPoint: 0,
  });

  const canManageInventory = user?.role === "OWNER" || user?.role === "MANAGER";

  async function handleCreateProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    await createProduct.mutateAsync({
      ...formState,
      description: formState.description || null,
      onHandQuantity: Number(formState.onHandQuantity),
      reorderPoint: Number(formState.reorderPoint),
    });

    setFormState({
      sku: "",
      name: "",
      description: "",
      onHandQuantity: 0,
      reorderPoint: 0,
    });
  }

  return (
    <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-3xl bg-white p-6 shadow-card">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl">Inventory</h2>
            <p className="text-sm text-ink/70">On-hand, reserved, and available stock in one view.</p>
          </div>
        </div>

        {isLoading ? <p>Loading products...</p> : null}

        <div className="space-y-4">
          {products?.map((product) => (
            <article key={product.id} className="rounded-2xl border border-ink/10 p-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-ink/50">{product.sku}</p>
                  <h3 className="text-lg font-semibold">{product.name}</h3>
                  <p className="text-sm text-ink/70">{product.description || "No description"}</p>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center text-sm">
                  <div className="rounded-2xl bg-sand/60 px-4 py-3">
                    <p className="text-xs text-ink/60">On hand</p>
                    <p className="font-semibold">{product.onHandQuantity}</p>
                  </div>
                  <div className="rounded-2xl bg-sand/60 px-4 py-3">
                    <p className="text-xs text-ink/60">Reserved</p>
                    <p className="font-semibold">{product.reservedQuantity}</p>
                  </div>
                  <div className="rounded-2xl bg-sand/60 px-4 py-3">
                    <p className="text-xs text-ink/60">Available</p>
                    <p className="font-semibold">{product.availableQuantity}</p>
                  </div>
                </div>
              </div>

              {canManageInventory ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    className="rounded-full bg-pine px-4 py-2 text-sm font-medium text-white"
                    onClick={() =>
                      updateProduct.mutate({
                        productId: product.id,
                        payload: {
                          onHandQuantity: product.onHandQuantity + 1,
                        },
                      })
                    }
                    type="button"
                  >
                    Receive 1 unit
                  </button>
                  <button
                    className="rounded-full bg-ember px-4 py-2 text-sm font-medium text-white"
                    onClick={() =>
                      updateProduct.mutate({
                        productId: product.id,
                        payload: {
                          reorderPoint: product.reorderPoint + 1,
                        },
                      })
                    }
                    type="button"
                  >
                    Raise reorder point
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </div>

      <div className="rounded-3xl bg-ink p-6 text-white shadow-card">
        <h2 className="font-display text-2xl">Add Product</h2>
        <p className="mt-2 text-sm text-white/70">
          Restricted to owners and managers so clerks cannot change inventory definitions.
        </p>

        {canManageInventory ? (
          <form className="mt-6 space-y-4" onSubmit={handleCreateProduct}>
            <input
              className="w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-3"
              placeholder="SKU"
              value={formState.sku}
              onChange={(event) => setFormState((current) => ({ ...current, sku: event.target.value }))}
            />
            <input
              className="w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-3"
              placeholder="Product name"
              value={formState.name}
              onChange={(event) => setFormState((current) => ({ ...current, name: event.target.value }))}
            />
            <textarea
              className="min-h-28 w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-3"
              placeholder="Description"
              value={formState.description}
              onChange={(event) => setFormState((current) => ({ ...current, description: event.target.value }))}
            />
            <div className="grid grid-cols-2 gap-4">
              <input
                className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3"
                placeholder="On hand"
                type="number"
                value={formState.onHandQuantity}
                onChange={(event) =>
                  setFormState((current) => ({ ...current, onHandQuantity: Number(event.target.value) }))
                }
              />
              <input
                className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3"
                placeholder="Reorder point"
                type="number"
                value={formState.reorderPoint}
                onChange={(event) =>
                  setFormState((current) => ({ ...current, reorderPoint: Number(event.target.value) }))
                }
              />
            </div>
            <button
              className="w-full rounded-2xl bg-paper px-4 py-3 font-semibold text-ink"
              disabled={createProduct.isPending}
              type="submit"
            >
              {createProduct.isPending ? "Saving..." : "Create product"}
            </button>
            {createProduct.error ? (
              <p className="text-sm text-rose-200">{createProduct.error.message}</p>
            ) : null}
          </form>
        ) : (
          <div className="mt-6 rounded-2xl border border-white/20 bg-white/10 p-4 text-sm text-white/80">
            Your role can view stock but cannot create or edit products.
          </div>
        )}
      </div>
    </section>
  );
}
