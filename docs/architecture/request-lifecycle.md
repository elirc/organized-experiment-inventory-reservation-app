# Request Lifecycle

Request: Create a reservation hold
1. `app/api/reservations/route.ts` — `POST` builds a request context with `createReservation` permission and parses the body with `createReservationSchema`.
2. `src/lib/http/request-context.ts` — `buildRequestContext()` verifies the session and checks that the actor can create reservations.
3. `src/lib/validation/reservationSchemas.ts` — `createReservationSchema.parse()` rejects duplicate product lines, past expiration times, and invalid quantities.
4. `src/services/reservationService.ts` — `createReservation()` opens a serializable transaction, loads the products, checks availability, increments reserved counters, creates the reservation row, and writes audit history.
5. `src/repositories/productRepository.ts` — `findByIds()` loads products for stock checks and `adjustReservedQuantity()` increments the reserved counters.
6. `src/repositories/reservationRepository.ts` — `create()` writes the reservation and its lines with the related includes needed for the response.
7. `src/services/alerts/lowStockAlertService.ts` — `syncLowStockAlertForProduct()` opens or resolves alerts after the counters move.
8. Returns `200` with the reservation shape returned by `mapReservation()`.

Request: Update a product's on-hand quantity
1. `app/api/inventory/products/[productId]/route.ts` — `PATCH` requires `manageInventory` permission and parses the patch body with `updateProductSchema`.
2. `src/lib/http/request-context.ts` — `buildRequestContext()` rejects a clerk before any product lookup occurs.
3. `src/lib/validation/productSchemas.ts` — `updateProductSchema.parse()` ensures only known fields are patched and at least one field is present.
4. `src/services/inventoryService.ts` — `updateProduct()` loads the existing product, blocks changes that would move `onHandQuantity` below `reservedQuantity`, updates the product inside a transaction, syncs alerts, and writes an audit log.
5. `src/repositories/productRepository.ts` — `findById()` reads the current product and `update()` writes the mutation.
6. `src/services/alerts/lowStockAlertService.ts` — re-evaluates the current low-stock state after the product changes.
7. Returns `200` with the updated product DTO.

Request: Reconcile all alerts manually
1. `app/api/alerts/reconcile/route.ts` — `POST` requires `reconcileAlerts` permission and parses the body with `alertReconcileSchema`.
2. `src/lib/http/request-context.ts` — `buildRequestContext()` verifies the actor is an owner or manager.
3. `src/lib/validation/alertSchemas.ts` — `alertReconcileSchema.parse()` normalizes the optional `force` flag.
4. `src/services/alertService.ts` — `reconcileAlerts()` opens a transaction, loads all products, runs low-stock sync for each product, and records an audit row for the sweep.
5. `src/repositories/productRepository.ts` — `list()` loads the full product set for the sweep.
6. `src/repositories/alertRepository.ts` — `findByProductId()` and `upsertByProductId()` keep one current alert row per product.
7. Returns `200` with `{ reconciledCount, alerts }`.

Request: Clerk attempts to update inventory and is rejected
1. `app/api/inventory/products/[productId]/route.ts` — `PATCH` starts by asking for `manageInventory`.
2. `src/lib/http/request-context.ts` — `buildRequestContext()` loads the session and calls `hasPermission()` from `src/lib/permissions/roles.ts`.
3. `src/lib/permissions/roles.ts` — `hasPermission()` returns `false` for a `CLERK` asking for `manageInventory`.
4. `src/lib/http/request-context.ts` — throws `AuthorizationError`.
5. `src/lib/http/route-helpers.ts` — `withRouteHandler()` converts the error into a JSON `403`.
6. Returns `403` with `{ error: { code: "FORBIDDEN", ... } }`.

Request: Reservation create payload is invalid and is rejected
1. `app/api/reservations/route.ts` — `POST` reads the request body.
2. `src/lib/validation/reservationSchemas.ts` — `createReservationSchema.parse()` detects the invalid field such as duplicate product lines or a past expiration time.
3. `src/lib/http/route-helpers.ts` — `parseJsonBody()` converts the Zod issue into `ValidationBoundaryError`.
4. `src/lib/http/route-helpers.ts` — `withRouteHandler()` returns a JSON `422`.
5. Returns `422` with `{ error: { code: "VALIDATION_ERROR", details: ... } }`.

---

## Line-anchored versions of the traces above

The traces above give the order of calls. This section adds the exact lines, so you can step through them in an editor. Every line number was checked against the current source.

### Create a reservation hold, line by line
| # | Location | What happens |
|---|---|---|
| 1 | `app/api/reservations/route.ts:20-26` | `POST` wraps everything in `withRouteHandler()` |
| 2 | `src/lib/http/request-context.ts:17` | `requireSessionUser()` reads the cookie and loads the session and user |
| 3 | `src/lib/http/request-context.ts:21-23` | `hasPermission(actor.role, "createReservation")`; on failure, `AuthorizationError` → 403 |
| 4 | `src/lib/http/route-helpers.ts:30-45` | `request.json()` then `schema.parse()`. A `SyntaxError` becomes 422 "must be valid JSON"; a `ZodError` becomes 422 with `error.flatten()` details |
| 5 | `src/lib/validation/reservationSchemas.ts:15-45` | 1 to 15 lines, quantity 1 to 500, no duplicate `productId`, `expiresAt > now` |
| 6 | `src/services/reservationService.ts:95` | `prisma.$transaction(async (tx) => ..., { isolationLevel: Serializable })` (options at `:182-184`) |
| 7 | `:97-104` | `findByIds()`. If fewer products come back than lines sent → `NotFoundError` 404 |
| 8 | `:108-126` | for each line: product must be active (409), and `available >= quantity` (409 with details) |
| 9 | `:128-140` | for each line: `adjustReservedQuantity(+qty)` (atomic `increment`, `productRepository.ts:67-69`) |
| 10 | `:142-163` | `reservationRepository.create()` with nested lines and snapshot fields |
| 11 | `:165-167` | `syncLowStockAlertForProduct()` for each touched product, inside the same `tx` |
| 12 | `:169-178` | `RESERVATION_CREATED` audit row, inside the same `tx` |
| 13 | `src/lib/http/route-helpers.ts:49` | `jsonOk()` → `200 { data: <reservation> }`. Note: 200, not 201 |

### Update a product, line by line
| # | Location | What happens |
|---|---|---|
| 1 | `app/api/inventory/products/[productId]/route.ts:18` | `manageInventory` gate |
| 2 | `:19` | `updateProductSchema`: all fields optional, at least one key (`productSchemas.ts:25-30`) |
| 3 | `:20` | `await params` (Next 15 async params) |
| 4 | `src/services/inventoryService.ts:61-65` | load the product or return 404 |
| 5 | `:67-77` | if `onHandQuantity` is sent and is less than `reservedQuantity` → 409 with `{ reservedQuantity }` |
| 6 | `:81` | `productRepository.update()`, which writes absolute values |
| 7 | `:82-90` | alert sync, then a `PRODUCT_ADJUSTED` audit with the raw input as metadata |

The `refine` at `productSchemas.ts:25-30` checks `Object.keys(input).length > 0`, and Zod's default object parsing drops unknown keys. So a body like `{ "sku": "NEW" }` parses to `{}` and is rejected with 422. That is the intended outcome, but the reason given is "At least one field must be updated", not "sku is not editable".

### Release and complete, line by line (not traced above)
| Step | Release (`reservationService.ts`) | Complete (`reservationService.ts`) |
|---|---|---|
| Gate | `manageReservationLifecycle`, `release/route.ts:18` | same, `complete/route.ts:18` |
| Load | `getVisibleReservationOrThrow()` `:194` | `:254` |
| Status guard | `:196-198` → 409 | `:256-258` → 409 |
| Per-line guard | `reservedQuantity < qty` → 409 "drift" `:203-205` | `onHandQuantity < qty` → 409 `:263-267`; then `reservedQuantity < qty` → 409 `:269-271` |
| Counter write | `adjustReservedQuantity(-qty)` `:207-211` | `adjustOnHandAndReserved(qty)` (both decremented) `:273-277` |
| Alert sync | `:213` (per line) | `:279` (per line) |
| Notes | appends "Release reason: ..." `:216-218` | appends "Completion note: ..." `:282-284` |
| Status write | `RELEASED` + `releasedBy` and `releasedAt` `:220-229` | `COMPLETED` + `completedBy` and `completedAt` `:286-295` |
| Audit | `RESERVATION_RELEASED` `:231-238` | `RESERVATION_COMPLETED` `:297-304` |
| Isolation | Serializable `:242-244` | Serializable `:308-310` |

The per-line guards read `line.product`, which comes from the `include` in `reservationInclude` (`reservationRepository.ts:17-26`). That data was loaded inside the same transaction at the start of the method. Because the counter writes use `increment`/`decrement`, the guards do not need to re-read the product after each line.

## Error mapping (all routes except login)

`withRouteHandler()` (`src/lib/http/route-helpers.ts:47-61`) maps errors to responses as follows:

| Thrown | Status | `error.code` |
|---|---|---|
| `AuthenticationError` | 401 | `AUTHENTICATION_REQUIRED` |
| `AuthorizationError` | 403 | `FORBIDDEN` |
| `NotFoundError` | 404 | `NOT_FOUND` |
| `ConflictError` | 409 | `CONFLICT` |
| `ValidationBoundaryError` / `ZodError` | 422 | `VALIDATION_ERROR` |
| anything else, including every Prisma error | 500 | `INTERNAL_ERROR` |

The last row matters for concurrency. When two `Serializable` transactions conflict, PostgreSQL aborts one of them, and Prisma raises a `PrismaClientKnownRequestError` (code `P2034` for transaction write conflicts). Because that error is not an `AppError`, the client gets an opaque 500 and the UI shows "Unexpected server error" (`src/lib/http/client.ts:31-33`). No retry and no logging happens in `withRouteHandler()`: the error is swallowed without a `console.error`. A unique-constraint violation, such as creating a product with an existing SKU (`P2002`), also becomes 500 instead of 409.

## Request: two managers release the same reservation at the same moment (expected behavior, not run)

1. Both requests pass `buildRequestContext("manageReservationLifecycle")`.
2. Both transactions read the reservation as `ACTIVE` at `reservationService.ts:194-198`, because neither has committed yet.
3. Both issue `UPDATE "Product" SET "reservedQuantity" = "reservedQuantity" - qty` at `:207-211`. Under SERIALIZABLE, PostgreSQL makes the second updater wait for the first. When the first commits, the second fails with a serialization error.
4. Result: one `200`, one `500`, and the counter is decremented once. Correctness holds, but the error contract does not.
5. Without the `isolationLevel` option, PostgreSQL's default READ COMMITTED would let the second `UPDATE` re-read the row and apply its decrement. That would double-release the stock, because the status guard at step 2 was evaluated on a stale read and `updateLifecycle()` has no `status = ACTIVE` condition.

This was not run because no PostgreSQL instance was available. It describes documented PostgreSQL SERIALIZABLE semantics applied to this code path.
