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

## Route-by-route authorization table (verified)

Every exported handler under `app/api`, with the line where auth is enforced:

| Handler | Auth call | Permission | Body schema (parsed after auth) |
|---|---|---|---|
| `GET app/api/inventory/products/route.ts` | `:15` | `viewInventory` | none |
| `POST app/api/inventory/products/route.ts` | `:22` | `manageInventory` | `createProductSchema` `:23` |
| `PATCH app/api/inventory/products/[productId]/route.ts` | `:18` | `manageInventory` | `updateProductSchema` `:19` |
| `GET app/api/reservations/route.ts` | `:15` | `viewReservation` | none |
| `POST app/api/reservations/route.ts` | `:22` | `createReservation` | `createReservationSchema` `:23` |
| `GET app/api/reservations/[reservationId]/route.ts` | `:16` | `viewReservation` | none |
| `POST .../[reservationId]/release/route.ts` | `:18` | `manageReservationLifecycle` | `reservationLifecycleSchema` `:19` |
| `POST .../[reservationId]/complete/route.ts` | `:18` | `manageReservationLifecycle` | `reservationLifecycleSchema` `:19` |
| `GET app/api/alerts/route.ts` | `:14` | `viewAlerts` | none |
| `POST app/api/alerts/reconcile/route.ts` | `:15` | `reconcileAlerts` | `alertReconcileSchema` `:16` |
| `GET app/api/auth/me/route.ts` | `requireSessionUser()` `:11` | any session | none |
| `POST app/api/auth/login/route.ts` | none (public) | — | `loginSchema` `:16` |

No route skips its check, and in every route the check comes before the body is parsed. Path parameters such as `productId` and `reservationId` are never validated against `cuidSchema`, even though `src/lib/validation/common.ts:3` defines one. A malformed ID falls through to a database lookup that finds nothing, and the client gets `404`.

## Permission matrix (executed)

The real `hasPermission()` was run for every role and permission. The method is described in `docs/learning/guided-reading-path.md` under "Exercise ladder".

| Permission | OWNER | MANAGER | CLERK |
|---|---|---|---|
| `viewInventory` | yes | yes | yes |
| `manageInventory` | yes | yes | no |
| `viewAlerts` | yes | yes | no |
| `reconcileAlerts` | yes | yes | no |
| `createReservation` | yes | yes | yes |
| `viewReservation` | yes | yes | yes |
| `manageReservationLifecycle` | yes | yes | no |

`hasPermission()` (`src/lib/permissions/roles.ts:22-26`) uses `Array.includes`, so an unknown permission key throws a `TypeError` rather than returning `false`. TypeScript prevents that at compile time through the `AppPermission` key type (`:20`).

## Session lifecycle, end to end

1. **Creation.** `authService.login()` looks up an active user (`src/services/authService.ts:22`). It then compares `user.passwordHash !== input.password` as plain strings (`:26`); the senior note at `:24-25` flags this as demo-only. It creates a session with a `randomUUID()` token and an 8-hour expiry (`:18`, `:30-31`).
2. **Audit.** The `LOGIN` audit row (`:33-39`) is written without a transaction client, so it is not atomic with the session insert. If the audit insert fails, the session row already exists. The route's `catch` then returns `500` (`app/api/auth/login/route.ts:31-37`), and the client never receives the cookie, which leaves an orphan session row.
3. **Cookie.** `httpOnly: true`, `sameSite: "lax"`, `secure` only in production, `path: "/"`, `expires` = session expiry (`app/api/auth/login/route.ts:20-28`).
4. **Verification.** `getSessionUser()` reads the cookie (`src/lib/auth/session.ts:29`). It then loads the session with an `expiresAt > now` filter (`src/repositories/sessionRepository.ts:23-35`) and rejects inactive users (`src/lib/auth/session.ts:16-18`). This runs on every request. Nothing is cached.
5. **Logout and revocation.** No logout route exists. `sessionRepository.deleteByToken()` (`src/repositories/sessionRepository.ts:36-42`) has no callers. Today a session ends only when its 8 hours run out or when the user is set `isActive = false` in the database.
6. **Rate limiting.** None. `POST /api/auth/login` can be called without limit.

`loginSchema` requires passwords of 8 to 128 characters (`src/lib/validation/authSchemas.ts:14`). The seeded demo passwords (`prisma/seed.ts:20`, `:31`, `:42`) meet that rule.

## Where role logic is duplicated outside `roles.ts`

| Location | Expression | Equivalent permission |
|---|---|---|
| `src/repositories/reservationRepository.ts:33`, `:42` | `actor.role === "CLERK"` | the inverse of `canViewAllReservations()` |
| `src/components/inventory/reservation-panel.tsx:43` | `role === "OWNER" \|\| role === "MANAGER"` | `manageReservationLifecycle` |
| `src/components/inventory/product-panel.tsx:29` | same | `manageInventory` |

`canViewAllReservations()` (`src/lib/permissions/roles.ts:28-30`) exists but has no callers. `src/components/layout/top-nav.tsx:23` and `app/dashboard/page.tsx:39` do use `hasPermission()`.

## Findings

1. **No session revocation path** (high for production, acceptable for a demo). See the session lifecycle above.
2. **Visibility scoping is a deny-list.** The repository filters only when the role is exactly `CLERK` (`reservationRepository.ts:33`). If a new role is added to the `UserRole` enum and not handled here, it can see every reservation. An allow-list based on `canViewAllReservations(actor.role)` would fail closed.
3. **Lifecycle permission ignores ownership.** Any OWNER or MANAGER can release or complete any reservation. That is intended. However, a clerk cannot release their own hold, and the UI hides the buttons from clerks, which matches.
4. **`403` versus `404`.** For a clerk, `GET /api/reservations/<someone-else's id>` returns `404` (`src/services/reservationService.ts:77-81`). For a clerk, `POST .../release` on any ID returns `403` before the reservation is looked up, so it reveals nothing. Both are consistent with the enumeration-resistance goal.

## Debugging scenarios

- **"Logged in, but every API call returns 401."** Check whether the cookie name in `src/lib/auth/constants.ts:1` matches the cookie you see in the browser. Then check `Session.expiresAt` for that token. Finally, check `User.isActive`, because `mapSessionUser()` returns `null` for inactive users (`src/lib/auth/session.ts:16`).
- **"Manager gets 403 on Reconcile."** Confirm the role on the `User` row. Roles are reloaded on every request, so a role change takes effect on the next call without a new login.
- **"Clerk sees an empty list but the reservation exists."** This is expected if the clerk did not create it (`createdByUserId` filter, `reservationRepository.ts:33`).
- **Login works locally but the cookie is missing over plain HTTP in production.** `secure` is set when `NODE_ENV === "production"` (`login/route.ts:26`), and browsers drop secure cookies on non-HTTPS origins.
