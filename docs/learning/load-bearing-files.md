# Load-Bearing Files

## `prisma/schema.prisma`
- What it does: Defines the database model, lifecycle enums, and the counter-based stock design.
- What calls it: Prisma Client generation and every repository depend on this schema shape.
- What it calls: Nothing directly, but it constrains `prisma/seed.ts` and all Prisma queries.
- What would break or become insecure if this file were wrong: Stock math, reservation transitions, and alert lifecycle assumptions would all drift.
- What a junior engineer would likely miswrite here: They would collapse `reservedQuantity` into `onHandQuantity` and lose the distinction between held and sold inventory.

## `src/lib/http/request-context.ts`
- What it does: Verifies the signed-in actor and enforces route-level permissions.
- What calls it: `app/api/inventory/products/route.ts`, `app/api/inventory/products/[productId]/route.ts`, `app/api/reservations/route.ts`, `app/api/reservations/[reservationId]/route.ts` (missing from earlier versions of this list; it calls `buildRequestContext("viewReservation")` at `:16`), `app/api/reservations/[reservationId]/release/route.ts`, `app/api/reservations/[reservationId]/complete/route.ts`, `app/api/alerts/route.ts`, and `app/api/alerts/reconcile/route.ts`. Together these files make 10 call sites.
- Line anchors: `buildRequestContext()` is `src/lib/http/request-context.ts:16-26`; the permission check is `:21-23`.
- What it calls: `src/lib/auth/session.ts` and `src/lib/permissions/roles.ts`.
- What would break or become insecure if this file were wrong: Protected routes would devolve into ad hoc checks, and role escalation bugs would spread fast.
- What a junior engineer would likely miswrite here: They would perform permission checks after reading or mutating domain data.

## `src/repositories/reservationRepository.ts`
- What it does: Owns reservation queries and clerk visibility scoping.
- What calls it: `src/services/reservationService.ts`.
- What it calls: Prisma through `src/lib/prisma/client.ts`.
- What would break or become insecure if this file were wrong: Clerks could read reservations they do not own, and services would start reimplementing visibility rules inconsistently.
- What a junior engineer would likely miswrite here: They would forget to scope `findVisibleById()` even if they remembered to scope list queries.

## `src/services/inventoryService.ts`
- What it does: Owns product creation and product updates, including alert sync and audit logging.
- What calls it: `app/api/inventory/products/route.ts` and `app/api/inventory/products/[productId]/route.ts`.
- What it calls: `src/repositories/productRepository.ts`, `src/services/alerts/lowStockAlertService.ts`, and `src/repositories/auditLogRepository.ts`.
- What would break or become insecure if this file were wrong: Managers could set on-hand stock below active reservations, causing silent oversell or incorrect releases.
- What a junior engineer would likely miswrite here: They would update the product row without reevaluating low-stock alerts.

## `src/services/reservationService.ts`
- What it does: Owns reservation creation, visibility, release, and completion rules.
- What calls it: `app/api/reservations/route.ts`, `app/api/reservations/[reservationId]/route.ts`, `app/api/reservations/[reservationId]/release/route.ts`, and `app/api/reservations/[reservationId]/complete/route.ts`.
- What it calls: `src/repositories/reservationRepository.ts`, `src/repositories/productRepository.ts`, `src/services/alerts/lowStockAlertService.ts`, and `src/repositories/auditLogRepository.ts`.
- What would break or become insecure if this file were wrong: Reservation lifecycle integrity would collapse and product counters would drift under concurrent or invalid transitions.
- What a junior engineer would likely miswrite here: They would split stock updates and reservation writes into separate non-transactional steps.

## `src/services/alerts/lowStockAlertService.ts`
- What it does: Centralizes how product stock maps to an open or resolved alert state.
- What calls it: `src/services/inventoryService.ts`, `src/services/reservationService.ts`, and `src/services/alertService.ts`.
- What it calls: `src/repositories/alertRepository.ts` and `src/repositories/auditLogRepository.ts`.
- What would break or become insecure if this file were wrong: The dashboard would show stale alert state even though stock changed correctly.
- What a junior engineer would likely miswrite here: They would create alerts but never resolve them when stock recovers.

## `app/api/reservations/route.ts`
- What it does: Exposes the reservation list and create endpoints while keeping the route thin.
- What calls it: `src/hooks/useReservations.ts` through browser fetches.
- What it calls: `src/lib/http/request-context.ts`, `src/lib/validation/reservationSchemas.ts`, and `src/services/reservationService.ts`.
- What would break or become insecure if this file were wrong: Validation or permission checks could be skipped at the edge even if service logic is correct.
- What a junior engineer would likely miswrite here: They would start moving stock checks into the route handler.

## `src/components/inventory/reservation-panel.tsx`
- What it does: Presents the operator flow for holds, releases, and completions.
- What calls it: `app/dashboard/page.tsx` and `app/dashboard/reservations/page.tsx`.
- What it calls: `src/hooks/useReservations.ts`, `src/hooks/useProducts.ts`, and `src/hooks/useCurrentUser.ts`.
- What would break or become insecure if this file were wrong: The operator could be offered actions their role cannot actually execute, causing noisy failures and confusing UX.
- What a junior engineer would likely miswrite here: They would duplicate permission logic in JSX and let it drift from the server checks.
- **Correction:** This file already does that. `canManageLifecycle` is computed from role strings at `src/components/inventory/reservation-panel.tsx:43` instead of from `hasPermission(user.role, "manageReservationLifecycle")`. It matches the server today, but nothing keeps the two in sync.

## `src/lib/http/route-helpers.ts`
- What it does: `parseJsonBody()` (`:30-45`) turns bad JSON and Zod failures into `ValidationBoundaryError` (422). `withRouteHandler()` (`:47-61`) turns every `AppError` into JSON and everything else into `500 INTERNAL_ERROR`.
- What calls it: every route under `app/api` except `auth/login`, which imports `jsonOk`, `jsonError`, and `parseJsonBody` and writes its own try/catch (`app/api/auth/login/route.ts:14-38`).
- What it calls: `src/lib/http/errors.ts`, `zod`, `next/server`.
- What would break or become insecure if this file were wrong: error responses could leak internal messages, or every client would need its own error parsing. Today the opposite trade-off applies: Prisma errors, including SERIALIZABLE conflicts (`P2034`) and unique violations (`P2002`), become an opaque 500 and are not logged.
- What a junior engineer would likely miswrite here: `return jsonError(error as AppError)` for every error, which would send raw Prisma messages to the client.

## `src/repositories/productRepository.ts`
- What it does: product reads, writes, and the two counter helpers `adjustReservedQuantity()` (`:61-72`) and `adjustOnHandAndReserved()` (`:73-85`), both built on atomic `increment` and `decrement`.
- What calls it: `inventoryService`, `reservationService`, `alertService`.
- What it calls: Prisma, through `getClient(client)` (`:17-19`).
- What would break or become insecure if this file were wrong: if the helpers switched to read-modify-write (`reservedQuantity: product.reservedQuantity + delta`), concurrent holds at READ COMMITTED would lose updates. The atomic form is what keeps the counter arithmetic correct.
- What a junior engineer would likely miswrite here: forgetting to pass `client` to a new method, so it silently runs outside the caller's transaction, because `getClient()` falls back to the global `prisma`.

## `src/services/alertService.ts`
- What it does: `listAlerts()` (`:19-39`) and the reconcile sweep `reconcileAlerts()` (`:40-71`).
- What calls it: `app/api/alerts/route.ts:15` and `app/api/alerts/reconcile/route.ts:17`.
- What it calls: `productRepository.list()`, `syncLowStockAlertForProduct()`, `auditLogRepository.create()`.
- What would break or become insecure if this file were wrong: the only repair path for alert drift would be gone.
- What a junior engineer would likely miswrite here: they would assume the transaction makes the sweep snapshot-consistent. It is opened without `isolationLevel` (`:41-65`), so it runs at PostgreSQL's READ COMMITTED default. The senior note at `:43-44` overstates what it guarantees.

## `prisma/seed.ts`
- What it does: upserts 3 users, 2 products, 1 active reservation, and 1 `OPEN` alert.
- What calls it: `npm run prisma:seed`, via `package.json:16-18` (`tsx prisma/seed.ts`).
- What would break if this file were wrong: every manual test starts from its state. Today the beans alert it seeds is inconsistent with the alert rule (available 14 > reorder point 8). Note also that the `upsert ... update: {}` pattern means re-seeding does not reset counters on existing rows. Only the alert upsert has a non-empty `update` (`:97-102`).
- What a junior engineer would likely miswrite here: writing `reservedQuantity` that does not match the sum of the active reservation lines. This seed gets that part right: 4 reserved and one line of 4.
