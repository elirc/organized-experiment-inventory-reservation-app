"use client";

/**
 * Reservation workflow UI for creating holds and moving them through release or
 * completion. Reservation pages render this component, which consumes both
 * reservation and product hooks. A junior engineer often forgets the UI should
 * reflect role-specific visibility rules and lifecycle restrictions explicitly.
 */

import { FormEvent, useMemo, useState } from "react";

import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useProducts } from "@/hooks/useProducts";
import {
  useCompleteReservation,
  useCreateReservation,
  useReleaseReservation,
  useReservations,
} from "@/hooks/useReservations";

export function ReservationPanel() {
  const { data: user } = useCurrentUser();
  const { data: products } = useProducts();
  const { data: reservations, isLoading } = useReservations();
  const createReservation = useCreateReservation();
  const releaseReservation = useReleaseReservation();
  const completeReservation = useCompleteReservation();

  const [formState, setFormState] = useState({
    customerName: "",
    customerEmail: "",
    notes: "",
    productId: "",
    quantity: 1,
    expiresAt: "",
  });

  const selectedProduct = useMemo(
    () => products?.find((product) => product.id === formState.productId),
    [products, formState.productId],
  );

  const canManageLifecycle = user?.role === "OWNER" || user?.role === "MANAGER";

  async function handleCreateReservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    await createReservation.mutateAsync({
      customerName: formState.customerName,
      customerEmail: formState.customerEmail || undefined,
      notes: formState.notes || undefined,
      expiresAt: formState.expiresAt,
      lines: [
        {
          productId: formState.productId,
          quantity: Number(formState.quantity),
        },
      ],
    });

    setFormState({
      customerName: "",
      customerEmail: "",
      notes: "",
      productId: "",
      quantity: 1,
      expiresAt: "",
    });
  }

  return (
    <section className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
      <div className="rounded-3xl bg-white p-6 shadow-card">
        <h2 className="font-display text-2xl">Create Hold</h2>
        <p className="mt-2 text-sm text-ink/70">
          Holds reserve stock immediately but only managers and owners can release or complete them.
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleCreateReservation}>
          <input
            className="w-full rounded-2xl border border-ink/10 bg-paper/60 px-4 py-3"
            placeholder="Customer name"
            value={formState.customerName}
            onChange={(event) =>
              setFormState((current) => ({ ...current, customerName: event.target.value }))
            }
          />
          <input
            className="w-full rounded-2xl border border-ink/10 bg-paper/60 px-4 py-3"
            placeholder="Customer email"
            value={formState.customerEmail}
            onChange={(event) =>
              setFormState((current) => ({ ...current, customerEmail: event.target.value }))
            }
          />
          <select
            className="w-full rounded-2xl border border-ink/10 bg-paper/60 px-4 py-3"
            value={formState.productId}
            onChange={(event) => setFormState((current) => ({ ...current, productId: event.target.value }))}
          >
            <option value="">Select a product</option>
            {products?.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} ({product.availableQuantity} available)
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-4">
            <input
              className="rounded-2xl border border-ink/10 bg-paper/60 px-4 py-3"
              min={1}
              placeholder="Quantity"
              type="number"
              value={formState.quantity}
              onChange={(event) =>
                setFormState((current) => ({ ...current, quantity: Number(event.target.value) }))
              }
            />
            <input
              className="rounded-2xl border border-ink/10 bg-paper/60 px-4 py-3"
              type="datetime-local"
              value={formState.expiresAt}
              onChange={(event) =>
                setFormState((current) => ({ ...current, expiresAt: event.target.value }))
              }
            />
          </div>
          <textarea
            className="min-h-24 w-full rounded-2xl border border-ink/10 bg-paper/60 px-4 py-3"
            placeholder="Notes"
            value={formState.notes}
            onChange={(event) => setFormState((current) => ({ ...current, notes: event.target.value }))}
          />
          {selectedProduct ? (
            <div className="rounded-2xl bg-sand/70 p-4 text-sm text-ink/80">
              {selectedProduct.name} currently has {selectedProduct.availableQuantity} units available.
            </div>
          ) : null}
          <button
            className="w-full rounded-2xl bg-pine px-4 py-3 font-semibold text-white"
            disabled={createReservation.isPending}
            type="submit"
          >
            {createReservation.isPending ? "Saving..." : "Create reservation"}
          </button>
          {createReservation.error ? (
            <p className="text-sm text-danger">{createReservation.error.message}</p>
          ) : null}
        </form>
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-card">
        <div className="mb-5">
          <h2 className="font-display text-2xl">Active And Recent Holds</h2>
          <p className="text-sm text-ink/70">
            Clerks only see the reservations they created. Managers and owners see all reservations.
          </p>
        </div>

        {isLoading ? <p>Loading reservations...</p> : null}

        <div className="space-y-4">
          {reservations?.map((reservation) => (
            <article key={reservation.id} className="rounded-2xl border border-ink/10 p-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-ink/50">{reservation.code}</p>
                  <h3 className="text-lg font-semibold">{reservation.customerName}</h3>
                  <p className="text-sm text-ink/70">
                    {reservation.status} · expires {new Date(reservation.expiresAt).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-full bg-sand/70 px-4 py-2 text-sm">
                  Created by {reservation.createdBy?.name ?? "Unknown"}
                </div>
              </div>

              <ul className="mt-4 space-y-2 text-sm text-ink/80">
                {reservation.lines.map((line) => (
                  <li key={line.id} className="rounded-2xl bg-paper/80 px-4 py-3">
                    {line.productSnapshotName} · {line.quantity} unit(s)
                  </li>
                ))}
              </ul>

              {reservation.status === "ACTIVE" && canManageLifecycle ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    className="rounded-full bg-ember px-4 py-2 text-sm font-medium text-white"
                    onClick={() =>
                      releaseReservation.mutate({
                        reservationId: reservation.id,
                        payload: { reason: "Released from dashboard" },
                      })
                    }
                    type="button"
                  >
                    Release
                  </button>
                  <button
                    className="rounded-full bg-pine px-4 py-2 text-sm font-medium text-white"
                    onClick={() =>
                      completeReservation.mutate({
                        reservationId: reservation.id,
                        payload: { reason: "Completed from dashboard" },
                      })
                    }
                    type="button"
                  >
                    Complete sale
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
