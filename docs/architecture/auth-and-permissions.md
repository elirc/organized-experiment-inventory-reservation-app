# Auth And Permissions

## Session Flow

Session creation starts in `app/api/auth/login/route.ts` when `POST` parses the body with `loginSchema`. The route then calls `authService.login()` in `src/services/authService.ts`, which loads the user with `userRepository.findActiveByEmail()` and creates the session row with `sessionRepository.create()`. The cookie is written back in `app/api/auth/login/route.ts`.

Session verification happens in `src/lib/auth/session.ts`. `getSessionUser()` reads the cookie named in `src/lib/auth/constants.ts`, calls `sessionRepository.findValidByToken()`, and maps the database user into the `SessionUser` shape used everywhere else.

## Route Authorization

API routes call `buildRequestContext()` in `src/lib/http/request-context.ts` before touching any service logic. That function calls `requireSessionUser()` from `src/lib/auth/session.ts` and then checks the requested permission through `hasPermission()` in `src/lib/permissions/roles.ts`.

Examples:
- Inventory reads go through `buildRequestContext("viewInventory")` in `app/api/inventory/products/route.ts`.
- Inventory writes go through `buildRequestContext("manageInventory")` in `app/api/inventory/products/[productId]/route.ts`.
- Reservation lifecycle actions go through `buildRequestContext("manageReservationLifecycle")` in `app/api/reservations/[reservationId]/release/route.ts` and `app/api/reservations/[reservationId]/complete/route.ts`.
- Alert pages and routes use `viewAlerts` and `reconcileAlerts` in `app/dashboard/alerts/page.tsx`, `app/api/alerts/route.ts`, and `app/api/alerts/reconcile/route.ts`.

## Page Authorization

Server-rendered pages do not rely on client-side hiding alone. `requirePageUser()` and `requirePagePermission()` in `src/lib/auth/pageAccess.ts` protect `app/dashboard/layout.tsx`, `app/dashboard/inventory/page.tsx`, `app/dashboard/reservations/page.tsx`, and `app/dashboard/alerts/page.tsx` before the UI is rendered.

## Role Definitions

Roles are centralized in `src/lib/permissions/roles.ts`.

- `OWNER`
  Can view inventory, manage inventory, view alerts, reconcile alerts, create reservations, view reservations, and manage reservation lifecycle.

- `MANAGER`
  Same as `OWNER` in this app. The code path is the same permission matrix in `src/lib/permissions/roles.ts`.

- `CLERK`
  Can view inventory, create reservations, and view reservations.
  Cannot manage inventory.
  Cannot release or complete reservations.
  Cannot view or reconcile alerts.

## Visibility Scoping

Reservation visibility is not only role-based; it is also scoped by actor identity for clerks. `src/repositories/reservationRepository.ts` applies `createdByUserId: actor.id` inside both `listVisible()` and `findVisibleById()` when the role is `CLERK`. That means the service in `src/services/reservationService.ts` can call the repository and receive already-scoped data rather than reimplementing filtering in multiple places.

`src/services/reservationService.ts` intentionally throws `NotFoundError` from `getVisibleReservationOrThrow()` when a clerk cannot see a reservation. This prevents reservation ID enumeration.

## Multi-Tenancy

Multi-tenancy is not included because the product is a single-store inventory app, not a multi-organization platform.

To add multi-tenancy later:
- Add `tenantId` to tenant-owned models in `prisma/schema.prisma`, especially `User`, `Product`, `InventoryReservation`, `InventoryAlert`, `Session`, and `AuditLog`.
- Extend `SessionUser` in `src/types/auth.ts` and `getSessionUser()` in `src/lib/auth/session.ts` to carry `tenantId`.
- Change `buildRequestContext()` in `src/lib/http/request-context.ts` so every request context includes `tenantId`.
- Add tenant filters to every repository query in `src/repositories/productRepository.ts`, `src/repositories/reservationRepository.ts`, `src/repositories/alertRepository.ts`, `src/repositories/sessionRepository.ts`, and `src/repositories/auditLogRepository.ts`.
- Keep the tenant filter inside repositories so routes and UI still call the same service methods.
