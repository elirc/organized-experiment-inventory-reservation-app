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

---

# Concepts in depth: how each one shows up in this code

The summaries above say where to look. This section explains what the code actually does at those spots, including where it falls short. Line numbers were checked against the current source.

## Transaction boundaries and isolation levels

**In this code:** Five service methods open `prisma.$transaction(async (tx) => ..., { isolationLevel: Serializable })`:
- `createProduct` (`src/services/inventoryService.ts:39-56`)
- `updateProduct` (`:59-97`)
- `createReservation` (`src/services/reservationService.ts:95-185`)
- `releaseReservation` (`:192-245`)
- `completeReservation` (`:252-311`)

A sixth, `reconcileAlerts` (`src/services/alertService.ts:41-65`), opens a transaction **without** options, so on PostgreSQL it runs at READ COMMITTED. The harness confirmed this by recording the options argument: `undefined` for reconcile, `Serializable` for the others it called.

**Why it matters here:** The comment at `alertService.ts:43-44` says that loading products inside the transaction "avoids running a 'repair' job against a stale snapshot while writes are in flight." At READ COMMITTED that is not guaranteed. Each statement sees the data committed when that statement starts. Consider this sequence:
1. Reconcile reads the products.
2. A reservation for product P commits.
3. Reconcile then upserts P's alert based on the older counts.

Reconcile can write `RESOLVED` for a product that has just gone low. The next stock write to that product corrects it.

**Gap:** Serializable transactions in PostgreSQL can abort with a serialization error. Robust code retries them, and this code does not (see `docs/architecture/request-lifecycle.md`, "Error mapping").

## Read-then-write versus conditional update

**In this code:** The availability check (`reservationService.ts:115-125`) reads `onHandQuantity - reservedQuantity` and then calls `adjustReservedQuantity()`. That method uses an atomic `increment` (`productRepository.ts:64-71`). The increment itself is safe. The *decision* is made on a value read earlier.

**The alternative not taken:** A conditional update, such as `updateMany({ where: { id, reservedQuantity: { lte: onHand - qty } } ... })` with a check that `count === 1`, would make the check and the write a single statement. It would be correct even at READ COMMITTED. The code instead relies on SERIALIZABLE to catch the race. That works, but it surfaces as a 500 (see above).

**Same pattern elsewhere:** The lifecycle status guard (`:196-198`) is a read, and `updateLifecycle()` writes `where: { id }` only (`reservationRepository.ts:86-90`).

## Optimistic UI and absolute writes

**In this code:** "Receive 1 unit" sends `onHandQuantity: product.onHandQuantity + 1` (`src/components/inventory/product-panel.tsx:96`), and "Raise reorder point" sends `reorderPoint: product.reorderPoint + 1` (`:110`). Both are absolute values computed from the client cache. The query client keeps data fresh for 20 s and does not refetch on focus (`src/lib/query/query-client.ts:7-8`).

**Why it matters:** The server's `updateProduct()` checks only `onHandQuantity >= reservedQuantity` (`inventoryService.ts:67-77`). Suppose a manager completes a sale of 4 units, which decrements on-hand, and another manager's tab still shows the old count. When that tab clicks "Receive 1 unit", it writes the old count plus 1, and the sale's decrement disappears. Serializable isolation does not help, because the stale read happened in the browser, not in the transaction. An `increment` field, or an `expectedOnHand` precondition, would fix it.

## Snapshotting

**In this code:** `ReservationLine.productSnapshotSku` and `productSnapshotName` are written at creation (`reservationService.ts:151-160`) and shown in the UI (`reservation-panel.tsx:181`). They preserve what the customer was promised, even if the product is later renamed.

## Derived values

**In this code:** `availableQuantity` is never stored. It is computed in `mapProduct()` (`inventoryService.ts:27`), in `mapReservation()` (`reservationService.ts:64`), in `alertService.listAlerts()` (`alertService.ts:36`), and twice in `lowStockAlertService.ts` (`:15` and `:24`). That makes five copies of `onHandQuantity - reservedQuantity`. They agree today. A shared helper would remove the duplication.

## Idempotent side effects

**In this code:** `syncLowStockAlertForProduct()` writes an audit row only when the status actually changes (`lowStockAlertService.ts:43`, `:68`). The harness confirmed that two syncs of the same low product write one `ALERT_OPENED`. The row itself is *not* stable: `lastSeenAt` always moves, and `resolvedAt` moves on every healthy sync (`:62`). If anything ever keys off `updatedAt` on alerts, such as the `orderBy` at `alertRepository.ts:23-26`, every reconcile reorders the list.

## Error vocabulary

**In this code:** Five `AppError` subclasses (`src/lib/http/errors.ts:19-47`) map one-to-one onto 401, 403, 404, 409, and 422, and `withRouteHandler()` turns them into JSON (`route-helpers.ts:47-61`). The login route repeats this mapping by hand (`app/api/auth/login/route.ts:31-37`), because it needs to set a cookie on the success response. Any other error becomes `500 INTERNAL_ERROR` without being logged.

## Defense in depth for pages

**In this code:** `app/dashboard/layout.tsx:7` requires a signed-in user for every dashboard page. Each sub-page then requires its own permission, for example `app/dashboard/alerts/page.tsx:5`. A clerk who browses to `/dashboard/alerts` is redirected to `/dashboard` (`src/lib/auth/pageAccess.ts:24-26`). The API rejects the same clerk independently (`app/api/alerts/route.ts:14`). The overview page `app/dashboard/page.tsx` renders `ProductPanel` and `ReservationPanel` for every role (`:48-49`). Those panels hide the manager-only buttons with their own role checks.
