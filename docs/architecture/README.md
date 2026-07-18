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
  Example: `prisma/seed.ts` creates demo users, products, a reservation, and a low-stock alert.

- `tests/`
  Example: `tests/inventory-route-auth.test.ts` checks that a clerk cannot call a protected inventory write route.

- `docs/`
  Example: `docs/architecture/request-lifecycle.md` traces requests through real files in order.
  Example: `docs/learning/flow-traces.md` maps user actions to function calls across the codebase.
