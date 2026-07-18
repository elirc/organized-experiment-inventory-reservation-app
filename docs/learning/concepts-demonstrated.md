# Concepts Demonstrated

## Service layer
Where to look: `src/services/reservationService.ts` — `createReservation()`, `releaseReservation()`, and `completeReservation()` own business rules and transaction boundaries.
Also see: `src/services/inventoryService.ts` for a simpler CRUD-style service with side effects.
Risk if wrong: Rules drift into routes or components and become impossible to review or test.

## Repository pattern
Where to look: `src/repositories/reservationRepository.ts` — `listVisible()` and `findVisibleById()` encapsulate query shape and visibility scope.
Also see: `src/repositories/productRepository.ts` for product-specific write helpers.
Risk if wrong: Every service or route starts speaking raw Prisma and permission-sensitive filters get missed.

## Zod validation boundary
Where to look: `src/lib/validation/reservationSchemas.ts` — `createReservationSchema` rejects duplicate lines and past expirations before service code runs.
Also see: `src/lib/http/route-helpers.ts` for `parseJsonBody()`, which converts Zod failures into `422` responses.
Risk if wrong: Invalid input reaches transactions and causes domain bugs that should have been rejected at the edge.

## Auth/session flow
Where to look: `src/services/authService.ts` — `authService.login()` creates the session token and audit row.
Also see: `src/lib/auth/session.ts` for `getSessionUser()` and `requireSessionUser()`.
Risk if wrong: The app trusts stale or forged session state and privileged actions become spoofable.

## Role-based access control
Where to look: `src/lib/permissions/roles.ts` — `permissions` and `hasPermission()` define the permission matrix.
Also see: `src/lib/http/request-context.ts` for the route-level enforcement point.
Risk if wrong: A route can accidentally allow a clerk to manage inventory or view alerts.

## Status and state transitions
Where to look: `src/services/reservationService.ts` — `releaseReservation()` and `completeReservation()` enforce `ACTIVE` as the only legal starting state.
Also see: `tests/reservation-service-transition.test.ts` for the regression test around invalid transitions.
Risk if wrong: Releasing or completing the same reservation twice will corrupt stock counters.

## Audit logging
Where to look: `src/repositories/auditLogRepository.ts` — `create()` persists audit rows and accepts a transaction client when needed.
Also see: `src/services/inventoryService.ts` and `src/services/reservationService.ts` for transaction-scoped audit writes.
Risk if wrong: Operational actions become untraceable or audit rows survive when the domain mutation rolls back.

## Background-job style repair workflow
Where to look: `src/services/alertService.ts` — `reconcileAlerts()` behaves like an explicit repair job executed through an app route.
Also see: `app/api/alerts/reconcile/route.ts` for the route entry and `src/services/alerts/lowStockAlertService.ts` for per-product logic.
Risk if wrong: Alert state drifts after manual data repair or unexpected write failures and there is no first-class recovery path.

## Data isolation without multi-tenancy
Where to look: `src/repositories/reservationRepository.ts` — `createdByUserId: actor.id` scopes clerks to their own reservations.
Also see: `src/services/reservationService.ts` for `getVisibleReservationOrThrow()`, which returns not found instead of forbidden.
Risk if wrong: Clerks can enumerate or inspect reservations created by coworkers.

## Multi-tenancy readiness
Where to look: `docs/architecture/auth-and-permissions.md` — the Multi-Tenancy section lists the exact files that would need `tenantId` support.
Also see: `src/types/auth.ts` and `src/lib/http/request-context.ts` as the future context injection points.
Risk if wrong: A future tenant migration becomes a rewrite instead of a contained repository and context change.
