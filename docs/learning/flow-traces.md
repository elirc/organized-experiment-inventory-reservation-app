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
