# Architecture Overview

This project is a single-store inventory reservation app. It manages product stock, converts active holds into released or completed reservations, and keeps low-stock alerts in sync with stock changes.

The stack stays close to the default recommendation:
- Next.js App Router and React for the web surface in `app/` and `src/components/`
- TypeScript across every layer
- PostgreSQL with Prisma via `prisma/schema.prisma`
- Tailwind for UI styling in `app/globals.css`
- Zod validation in `src/lib/validation/*`
- React Query hooks in `src/hooks/*`
- REST routes in `app/api/*`

Prisma was chosen over Drizzle because this app benefits from Prisma's transaction ergonomics and rich relation includes in `src/services/reservationService.ts` and `src/repositories/reservationRepository.ts`. REST was chosen over tRPC because the request boundaries are part of the teaching artifact; the route handlers in `app/api/*` make auth, validation, and service delegation very easy to trace.

Multi-tenancy is not included. The product description is a small store, so a single-store model is the most realistic default. The code is still organized so tenant scoping could be layered in later by extending repository filters and request context assembly.

## Top-Level Folders

- `app/`
  Example: `app/api/reservations/route.ts` is the HTTP edge for listing and creating reservations.
  Example: `app/dashboard/alerts/page.tsx` is a protected page that requires alert-view permissions before rendering.

- `src/services/`
  Example: `src/services/reservationService.ts` owns reservation lifecycle rules and transaction boundaries.
  Example: `src/services/alertService.ts` owns the alert reconciliation workflow.

- `src/repositories/`
  Example: `src/repositories/productRepository.ts` owns product persistence and stock counter updates.
  Example: `src/repositories/reservationRepository.ts` owns reservation visibility queries and relation includes.

- `src/lib/`
  Example: `src/lib/auth/session.ts` resolves the signed-in user from the cookie-backed session.
  Example: `src/lib/http/request-context.ts` enforces route-level permissions before service code runs.
  Example: `src/lib/validation/reservationSchemas.ts` defines the trusted request shape for reservation creation and lifecycle actions.

- `src/hooks/`
  Example: `src/hooks/useReservations.ts` calls the reservation REST endpoints and invalidates dependent caches.

- `src/components/`
  Example: `src/components/inventory/reservation-panel.tsx` drives the reservation workflow UI without embedding business logic.

- `prisma/`
  Example: `prisma/schema.prisma` defines the core entities and lifecycle enums.
  Example: `prisma/seed.ts` creates demo users, products, a reservation, and an `OPEN` alert for `BEAN-001`. **Correction:** by the service's own rule, that seeded alert is not low stock. Beans have 18 on hand and 4 reserved, so 14 are available against a reorder point of 8. The first sync or reconcile resolves it. See `docs/architecture/domain-model.md`.

- `tests/`
  Example: `tests/inventory-route-auth.test.ts` checks that a clerk cannot call a protected inventory write route.

- `docs/`
  Example: `docs/architecture/request-lifecycle.md` traces requests through real files in order.
  Example: `docs/learning/flow-traces.md` maps user actions to function calls across the codebase.

## Layer map with entry points

| Layer | Files | Rule the layer is supposed to own | Where to verify |
|---|---|---|---|
| HTTP edge | `app/api/**/route.ts` (12 handlers) | auth gate, then body parse, then one service call | every handler is 5 to 10 lines; e.g. `app/api/reservations/route.ts:13-26` |
| Request plumbing | `src/lib/http/request-context.ts`, `route-helpers.ts`, `errors.ts` | session → actor, permission check, error → JSON | `request-context.ts:16-26`, `route-helpers.ts:47-61` |
| Validation | `src/lib/validation/*.ts` | shape, ranges, duplicate lines, future expiry | `reservationSchemas.ts:15-45` |
| Services | `src/services/*.ts` | transactions, stock invariants, lifecycle, audit | `reservationService.ts:94-312` |
| Repositories | `src/repositories/*.ts` | Prisma queries, clerk scoping, includes | `reservationRepository.ts:29-46` |
| Persistence | `prisma/schema.prisma` | unique constraints only; no `CHECK`s | `schema.prisma:74-146` |
| Pages | `app/dashboard/**` | redirect if not signed in or not permitted | `src/lib/auth/pageAccess.ts:13-29` |
| Client data | `src/hooks/*.ts` + `src/lib/http/client.ts` | fetch, unwrap `{ data }`, invalidate caches | `useReservations.ts:49-51` |
| Components | `src/components/**` | render, call hooks | `reservation-panel.tsx` |

Each service takes a `tx` and passes it to every repository call inside `prisma.$transaction(...)`. Repositories accept an optional `client?: DbClient` (`src/lib/prisma/types.ts:3`) and fall back to the global `prisma` when none is given. That design makes it easy to forget the `tx` in a new call. If you leave it out, the write silently runs outside the transaction. Two reads do run outside one on purpose, because they are not part of a write: `alertRepository.list()` (`src/repositories/alertRepository.ts:18-28`) and `reservationRepository.listVisible()` (`src/repositories/reservationRepository.ts:29-37`). Neither accepts a client.

## What the architecture does not include (verified absences)

Each item below was confirmed by searching the tracked files:

- **No `middleware.ts`.** Auth is enforced per route and per page. Nothing runs at the edge.
- **No logout route.** `sessionRepository.deleteByToken()` is unused.
- **No reservation expiry.** `ReservationStatus.EXPIRED` is declared at `prisma/schema.prisma:26` and never written. No scheduled job exists.
- **No migrations.** `prisma/` contains only `schema.prisma` and `seed.ts`. The `prisma:migrate` script (`package.json:13`) would generate migrations on first run.
- **No `.env.example`.** `DATABASE_URL` is read at `prisma/schema.prisma:13`, and you must supply it yourself.
- **No serialization-failure handling.** See "Error mapping" in `docs/architecture/request-lifecycle.md`.
- **No counter recompute.** Reconcile fixes alert rows. Nothing recomputes `Product.reservedQuantity` from the active `ReservationLine` rows.

## Running it

From `package.json`: `npm run prisma:generate`, `npm run prisma:migrate`, `npm run prisma:seed`, `npm run dev`, and `npm test` (Vitest). None of these were run while writing these docs, because installing dependencies was out of scope. The `docs/learning/testing-rationale.md` file explains what was checked instead, and how.

## Sibling implementation

`organized-experiment-inventory-reservation-app-ww37` is a separately written version of the same product. It uses an in-memory repository, header-based mock auth, only `active` and `released` holds, and no transactions. Reading the two side by side is a quick way to see what the Prisma transactions here actually buy you.
