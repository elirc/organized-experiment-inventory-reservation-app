# Flow Traces

## Flow: Login and session hydration
1. `src/components/login-form.tsx` — `handleSubmit()` calls `apiFetch("/api/auth/login")`.
2. `src/lib/http/client.ts` — `apiFetch()` sends the JSON request and unwraps the `{ data }` payload.
3. `app/api/auth/login/route.ts` — `POST` calls `parseJsonBody()` with `loginSchema`.
4. `src/lib/validation/authSchemas.ts` — `loginSchema.parse()` validates email and password shape.
5. `src/services/authService.ts` — `authService.login()` loads the user, verifies the demo password, creates a session, and writes an audit log.
6. `src/repositories/userRepository.ts` — `findActiveByEmail()` loads the user record.
7. `src/repositories/sessionRepository.ts` — `create()` persists the session token.
8. `src/repositories/auditLogRepository.ts` — `create()` records the login event.
9. `app/api/auth/login/route.ts` — writes the session cookie and returns the user shape.
10. `app/api/auth/me/route.ts` — later calls `requireSessionUser()` so `src/hooks/useCurrentUser.ts` can hydrate the actor.

## Flow: Manager creates a product
1. `src/components/inventory/product-panel.tsx` — `handleCreateProduct()` calls `useCreateProduct().mutateAsync()`.
2. `src/hooks/useProducts.ts` — `useCreateProduct()` fires `POST /api/inventory/products`.
3. `app/api/inventory/products/route.ts` — `POST` calls `buildRequestContext("manageInventory")`.
4. `src/lib/http/request-context.ts` — `buildRequestContext()` loads the actor and checks `hasPermission()`.
5. `src/lib/validation/productSchemas.ts` — `createProductSchema.parse()` validates the payload.
6. `src/services/inventoryService.ts` — `createProduct()` creates the row, syncs the low-stock alert, and records the audit event inside one transaction.
7. `src/repositories/productRepository.ts` — `create()` writes the product.
8. `src/services/alerts/lowStockAlertService.ts` — `syncLowStockAlertForProduct()` evaluates whether the new product starts in an open alert state.
9. `src/repositories/auditLogRepository.ts` — `create()` records the product creation.
10. Returns the created product DTO and invalidates product and alert caches in `src/hooks/useProducts.ts`.

## Flow: Clerk creates a reservation hold
1. `src/components/inventory/reservation-panel.tsx` — `handleCreateReservation()` calls `useCreateReservation().mutateAsync()`.
2. `src/hooks/useReservations.ts` — `useCreateReservation()` fires `POST /api/reservations`.
3. `app/api/reservations/route.ts` — `POST` calls `buildRequestContext("createReservation")` and `parseJsonBody(createReservationSchema)`.
4. `src/lib/http/request-context.ts` — `buildRequestContext()` verifies the clerk session.
5. `src/lib/validation/reservationSchemas.ts` — `createReservationSchema.parse()` validates quantities, expiration, and duplicate product rules.
6. `src/services/reservationService.ts` — `createReservation()` loads products, checks availability, increments `reservedQuantity`, creates the reservation, syncs alerts, and records the audit row inside a serializable transaction.
7. `src/repositories/productRepository.ts` — `findByIds()` loads products and `adjustReservedQuantity()` increments reserved counters.
8. `src/repositories/reservationRepository.ts` — `create()` writes the reservation and lines.
9. `src/services/alerts/lowStockAlertService.ts` — `syncLowStockAlertForProduct()` opens or resolves any low-stock alert changed by the hold.
10. Returns the reservation DTO and invalidates reservations, products, and alerts in `src/hooks/useReservations.ts`.

## Flow: Manager releases an active reservation
1. `src/components/inventory/reservation-panel.tsx` — the Release button calls `useReleaseReservation().mutate()`.
2. `src/hooks/useReservations.ts` — `useReleaseReservation()` fires `POST /api/reservations/[reservationId]/release`.
3. `app/api/reservations/[reservationId]/release/route.ts` — `POST` checks `manageReservationLifecycle` and validates `reservationLifecycleSchema`.
4. `src/services/reservationService.ts` — `releaseReservation()` loads the visible reservation, verifies `status === ACTIVE`, decrements `reservedQuantity`, updates the reservation status to `RELEASED`, syncs alerts, and writes an audit row.
5. `src/repositories/reservationRepository.ts` — `findVisibleById()` loads the scoped reservation and `updateLifecycle()` writes the new status fields.
6. `src/repositories/productRepository.ts` — `adjustReservedQuantity()` returns the stock to availability.
7. `src/services/alerts/lowStockAlertService.ts` — `syncLowStockAlertForProduct()` re-evaluates the alert state after stock is released.
8. Returns the updated reservation DTO.

## Flow: Clerk is denied an inventory update
1. `tests/inventory-route-auth.test.ts` — calls `PATCH()` from `app/api/inventory/products/[productId]/route.ts` with a mocked clerk session.
2. `app/api/inventory/products/[productId]/route.ts` — `PATCH` asks for `manageInventory`.
3. `src/lib/http/request-context.ts` — `buildRequestContext()` calls `hasPermission()` with the clerk role.
4. `src/lib/permissions/roles.ts` — `hasPermission()` returns `false` because `CLERK` is not in `manageInventory`.
5. `src/lib/http/request-context.ts` — throws `AuthorizationError`.
6. `src/lib/http/route-helpers.ts` — `withRouteHandler()` turns that into a `403` response.
7. Returns `{ error: { code: "FORBIDDEN" } }` and never reaches `inventoryService.updateProduct()`.

## Flow: Manual alert reconciliation
1. `src/components/inventory/alerts-panel.tsx` — the Reconcile button calls `useReconcileAlerts().mutate()`.
2. `src/hooks/useAlerts.ts` — `useReconcileAlerts()` fires `POST /api/alerts/reconcile`.
3. `app/api/alerts/reconcile/route.ts` — `POST` checks `reconcileAlerts` permission and parses `alertReconcileSchema`.
4. `src/services/alertService.ts` — `reconcileAlerts()` loads every product inside a transaction and loops through `syncLowStockAlertForProduct()`.
5. `src/repositories/productRepository.ts` — `list()` supplies the product set for the sweep.
6. `src/services/alerts/lowStockAlertService.ts` — `syncLowStockAlertForProduct()` computes the current alert status per product.
7. `src/repositories/alertRepository.ts` — `findByProductId()` and `upsertByProductId()` persist the current alert state.
8. `src/repositories/auditLogRepository.ts` — `create()` records the reconciliation job.
9. Returns `{ reconciledCount, alerts }` and invalidates alert and product caches.

Two details are easy to miss in this flow:
- The UI always sends `{ force: true }` (`src/hooks/useAlerts.ts:22`). The flag does not change which products are swept or how. It only appends " with force flag" to the audit summary (`src/services/alertService.ts:57`).
- `reconciledCount` is the number of products, not the number of alerts that changed (`:68`). A sweep that changed nothing still reports one count per product.

## Flow: Manager completes a sale (not covered above)
1. `src/components/inventory/reservation-panel.tsx:200-211` — "Complete sale" calls `completeReservation.mutate({ reservationId, payload: { reason: "Completed from dashboard" } })`. It is shown only when `status === "ACTIVE"` and `canManageLifecycle` is true (`:186`).
2. `src/hooks/useReservations.ts:73-88` — `POST /api/reservations/{id}/complete`; on success it invalidates reservations, products, and alerts (`:83-85`).
3. `app/api/reservations/[reservationId]/complete/route.ts:18-21` — `manageReservationLifecycle` gate, `reservationLifecycleSchema` (the `reason` must be 5 to 240 characters if present, `src/lib/validation/reservationSchemas.ts:48`), then `await params`.
4. `src/services/reservationService.ts:254` — `getVisibleReservationOrThrow()`. A manager is unscoped, so any ID that exists is found.
5. `:256-258` — status must be `ACTIVE`, or the request gets 409.
6. `:260-280` — for each line: on-hand must cover the quantity (409), reserved must cover the quantity (409, "drift"), then `adjustOnHandAndReserved(qty)` decrements both counters atomically (`src/repositories/productRepository.ts:73-85`), then alert sync.
7. `:282-284` — `notes` gains "\nCompletion note: Completed from dashboard".
8. `:286-295` — status `COMPLETED`, `completedByUserId`, `completedAt`.
9. `:297-304` — `RESERVATION_COMPLETED` audit with `{ reason }`.
10. Available stock is unchanged by completion: both `onHand` and `reserved` drop by `qty`, and the difference stays the same. The alert sync at step 6 therefore leaves the alert's status as it was. It still rewrites the row (`lastSeenAt`, and `resolvedAt` if healthy).

## Flow: A reservation passes its `expiresAt` (what does not happen)
1. A clerk creates a hold with `expiresAt` one hour ahead. Validation at `src/lib/validation/reservationSchemas.ts:36-44` passes.
2. One hour later, nothing runs. No scheduled job, route, or page load compares `expiresAt` with the current time. Searching `app/` and `src/` for `expiresAt` turns up only mapping code, the session repository, and the UI label.
3. The reservation stays `ACTIVE`, and its units stay in `reservedQuantity`. The product's available count and its low-stock alert both still reflect the hold.
4. The only way out is a manager clicking Release or Complete. Both succeed regardless of expiry.
5. The `@@index([status, expiresAt])` at `prisma/schema.prisma:114` suggests an expiry sweep was planned. `ReservationStatus.EXPIRED` (`:26`) is ready for one.

## Flow: Two clerks reserve the last units at the same moment (expected, not run)
1. `BEAN-001` has 18 on hand and 4 reserved, so 14 are available. Clerk A and Clerk B each `POST /api/reservations` for 10 units.
2. Both transactions run `findByIds()` (`reservationService.ts:97-100`) and see 14 available. Both pass the check at `:117`.
3. Both run `UPDATE ... reservedQuantity = reservedQuantity + 10` (`productRepository.ts:64-71`). PostgreSQL makes B's update wait for A's row lock.
4. A commits. Under SERIALIZABLE, B's update fails with a serialization error. Prisma rejects, and `withRouteHandler()` returns `500 INTERNAL_ERROR` (`src/lib/http/route-helpers.ts:59`).
5. Final state: `reservedQuantity = 14`, one reservation. There is no oversell. Clerk B sees "Unexpected server error" rather than "Not enough available stock".
6. To see this yourself, seed the database, then fire both requests together, for example with two `curl` commands in the background. Compare the status codes and `SELECT "reservedQuantity" FROM "Product" WHERE sku = 'BEAN-001'`.

## Flow: Stale "Receive 1 unit" erases a sale (by reading)
1. Manager A loads `/dashboard/inventory`. `BEAN-001` shows 18 on hand, cached for 20 s (`src/lib/query/query-client.ts:7`).
2. Manager B completes a 4-unit reservation for beans. On-hand drops to 14 and reserved drops to 0.
3. Within 20 s, Manager A clicks "Receive 1 unit". The client sends `{ onHandQuantity: 19 }` (`src/components/inventory/product-panel.tsx:96`).
4. `updateProduct()` checks only `19 >= reservedQuantity (0)` (`src/services/inventoryService.ts:67-77`) and writes 19.
5. Net effect: on-hand went from 18 to 14 to 19, instead of 18 to 14 to 15. The audit log does record both events, as `RESERVATION_COMPLETED` and `PRODUCT_ADJUSTED` with `metadata: {"onHandQuantity":19}`. So the discrepancy can be found later. Nothing prevents it.

---

## Debugging scenarios grounded in these flows

### "Reservation create returns 500 under load, but works when I retry"
- **Likely cause:** a SERIALIZABLE conflict between two holds on the same product, surfacing through `route-helpers.ts:59`.
- **Confirm:** add a temporary `console.error(error)` above `:59` and look for a Prisma error with code `P2034`.
- **Fix direction:** catch that code in `withRouteHandler()` or in the service and retry a bounded number of times, or map it to 409.

### "Release says 'Reserved quantity drift detected'"
- **Thrown at:** `reservationService.ts:203-205`, when `product.reservedQuantity < line.quantity`.
- **How it happens:** through the service layer, it cannot happen, because every hold increments and every release or complete decrements once. It means something wrote `reservedQuantity` directly, for example the seed (`prisma/seed.ts:54`) against a different set of reservation lines, or a manual SQL fix.
- **Diagnose:** compare `Product.reservedQuantity` with `SUM(quantity)` over `ReservationLine` joined to `InventoryReservation` where `status = 'ACTIVE'`. Reconcile will not repair this, because it only touches alert rows.

### "Alert dashboard shows OPEN for a product with plenty of stock"
- **First suspect:** the seed (`prisma/seed.ts:95-110`) on a fresh database. Click "Reconcile alerts" and it should flip to `RESOLVED`.
- **Second suspect:** a reconcile that ran at READ COMMITTED alongside a release. The next stock write to that product will correct it.

### "Clerk says their reservation disappeared"
- The clerk list is filtered by `createdByUserId` (`reservationRepository.ts:33`). If a manager created the hold on the clerk's behalf, the clerk never sees it.
- Releasing or completing does not delete a reservation. The list still shows it, with status `RELEASED` or `COMPLETED`.

### "Complete returns 409 'no longer has enough on-hand inventory'"
- **Thrown at:** `reservationService.ts:263-267`.
- **How it happens:** `updateProduct()` refuses to drop `onHandQuantity` below `reservedQuantity` (`inventoryService.ts:67-77`), and every active hold is part of `reservedQuantity`. So through the services, `onHand >= reserved >= line.quantity` should always hold.
- **Diagnose:** treat this exactly like the drift case above.
