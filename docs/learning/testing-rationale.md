# Testing Rationale

## `tests/inventory-route-auth.test.ts` — clerk inventory update is rejected
This is worth testing because inventory writes are a privileged operation with direct financial impact. If `app/api/inventory/products/[productId]/route.ts` ever stops rejecting clerks through `src/lib/http/request-context.ts`, the app would allow the lowest-privilege role to rewrite stock truth.

The production bug class this catches is privilege escalation through a thin route that accidentally skips or weakens centralized RBAC.

A more thorough production suite would add:
- an owner success case
- a manager success case
- a no-session `401` case

**Correction:** An earlier version of this list also suggested "a test that proves the service is not called when the guard fails." The existing test already asserts that at `tests/inventory-route-auth.test.ts:46` (`expect(updateProductMock).not.toHaveBeenCalled()`).

**What the test actually exercises:** It mocks `requireSessionUser` (`:6-8`) and `inventoryService` (`:10-14`), so the real `buildRequestContext()`, `hasPermission()`, and `withRouteHandler()` all run. The test proves the route-level wiring and the 403 JSON shape (`:44-45`). It does not touch Prisma.

## `tests/reservation-schemas.test.ts` — duplicate reservation lines are rejected at the boundary
This is worth testing because duplicated product lines look harmless in the UI but become ambiguous in stock accounting. Catching them in `src/lib/validation/reservationSchemas.ts` prevents `src/services/reservationService.ts` from inheriting a malformed request and guessing what the caller meant.

The production bug class this catches is bad input slipping into stock-affecting code and producing unexpected reservation totals or duplicate counter updates.

A more thorough production suite would add:
- a past-expiration test
- a zero-quantity test
- an invalid email test
- a route-level test that checks the `422` response body from `app/api/reservations/route.ts`

**What the test actually exercises:** It calls the real `createReservationSchema.safeParse()` with two lines that share a `productId` (`tests/reservation-schemas.test.ts:12-15`) and asserts only `success === false` (`:18`). The payload would fail for that reason alone: the expiry is 60 s ahead and the IDs are well-formed CUIDs. Still, the test does not assert *which* issue fired. A stronger version would assert that `result.error.issues[0].path` equals `["lines", 1, "productId"]`.

## `tests/reservation-service-transition.test.ts` — completed reservations cannot be released
This is worth testing because release and completion both move counters. If `src/services/reservationService.ts` ever allows a completed reservation back through `releaseReservation()`, the system could double-credit available stock and hide a real sale.

The production bug class this catches is invalid state transitions causing silent inventory corruption rather than loud failures.

A more thorough production suite would add:
- the mirror case for completing a released reservation
- tests that assert product repository methods are not called on invalid transitions
- a concurrency-oriented integration test around repeated lifecycle requests

**What the test actually exercises:** The mocked reservation has `lines: []` (`tests/reservation-service-transition.test.ts:47`). Suppose the status guard at `src/services/reservationService.ts:196-198` were deleted. The per-line loop at `:200-214` would make no repository calls, and `updateLifecycle` is a bare `vi.fn()` (`:17`). The next real call would be `auditLogRepository.create()` at `:231`, which is **not** mocked. It would run against the `{}` transaction client the test passes in at `:28-30` and throw `TypeError: Cannot read properties of undefined (reading 'create')`. The test would then fail at `:61`, because a `TypeError` is not a `ConflictError`. So the test does catch removal of the guard, but only by this indirect path. **Check (run):** the harness drove the real `releaseReservation()` with an `ACTIVE` reservation, `lines: []`, and a transaction client without `auditLog`. It threw exactly that `TypeError`. To make the regression explicit, give the mock a non-empty `lines` array and assert that `productRepository.adjustReservedQuantity` is never called.

## `tests/reservation-visibility.test.ts` — clerks cannot fetch another clerk's reservation
This is worth testing because read isolation matters as much as write protection. `src/repositories/reservationRepository.ts` scopes clerk queries by `createdByUserId`, and `src/services/reservationService.ts` turns invisible records into `NotFoundError` so reservation IDs cannot be enumerated.

The production bug class this catches is coworker data leakage through detail endpoints that look harmless because they are "read only."

A more thorough production suite would add:
- a clerk list query test
- a manager visibility success case
- a route-level test for `app/api/reservations/[reservationId]/route.ts`
- a future tenant-isolation variant if the app becomes multi-tenant

**Correction on scope:** This test mocks `reservationRepository.findVisibleById` to return `null` (`tests/reservation-visibility.test.ts:5-12`, `:21`). It therefore proves only that the service turns `null` into `NotFoundError` (`src/services/reservationService.ts:77-81`). It does **not** exercise the `createdByUserId` filter in `src/repositories/reservationRepository.ts:42`. If someone deleted that filter, this test would still pass. The scoping rule itself has no test. Covering it needs either an integration test against a database, or a unit test that mocks `prisma.inventoryReservation.findFirst` and asserts the `where` argument it receives.

## Can these tests run as checked in?

`npm test` runs `vitest run` (`package.json:10`). Vitest is a devDependency and was not installed while these docs were written, so the four tests above were **not run**. `vitest.config.ts:11-14` maps `@` to `src` and `@/app` to `app`. Three of the tests use top-level `await import(...)` after `vi.mock(...)`, so mocks are registered before the modules under test load.

## Checks that were run instead

To get evidence without installing anything, the real source files (from `git archive HEAD`) were loaded under Node 22 with `--experimental-transform-types`, an `@/` alias hook, and a stub `@prisma/client`. The method is described in `docs/learning/guided-reading-path.md`, "Exercise ladder". Seven checks ran, and all passed: the six below plus the guard-removal check described under `reservation-service-transition.test.ts`.

| Check | What it asserts | Result |
|---|---|---|
| Permission matrix | CLERK holds exactly `viewInventory`, `createReservation`, `viewReservation`; OWNER equals MANAGER | pass |
| Seed sanity | `BEAN-001` (18 on hand, 4 reserved, reorder point 8) is not low stock | pass: available 14 > 8 |
| Reconcile #1 | seeded `OPEN` beans alert → `RESOLVED`; healthy `TEA-002` gets a `RESOLVED` row with `openedAt: null`; reconcile's `$transaction` options are `undefined` | pass |
| Reconcile idempotency | the second run writes no `ALERT_*` audits but moves `resolvedAt` and adds a second `ALERT_RECONCILED` | pass |
| Sync OPEN idempotency | two syncs of a low product keep `openedAt` and write one `ALERT_OPENED` | pass |
| Isolation levels | `releaseReservation`, `completeReservation`, and `updateProduct` each pass `{ isolationLevel: "Serializable" }` | pass |

Not run: anything that needs PostgreSQL, so no oversell race and no real serialization failure. The fake transaction client runs callbacks one after another and cannot reproduce database-level conflicts.

## Tests worth adding, tied to findings

1. **Serialization failure contract.** Mock `prisma.$transaction` to reject with a Prisma error carrying `code: "P2034"`, call `POST /release`, and assert the status the team chooses. Today the result is 500 (`route-helpers.ts:59`).
2. **Clerk scoping at the query level.** Assert that `findFirst` receives `where: { id, createdByUserId: "clerk-2" }` for a CLERK actor and `where: { id }` for a MANAGER (`reservationRepository.ts:40-43`).
3. **Complete decrements both counters.** Mock `productRepository.adjustOnHandAndReserved` and assert it is called with each line quantity (`reservationService.ts:273-277`).
4. **No alert flapping.** Call `syncLowStockAlertForProduct` twice on a healthy product and assert whatever the team decides about `resolvedAt` (`lowStockAlertService.ts:62`). Today it changes on every call.
5. **On-hand below reserved.** `updateProduct` with `onHandQuantity: reserved - 1` → 409 with `details.reservedQuantity` (`inventoryService.ts:67-77`).
6. **Expired reservation.** Once an expiry rule exists, test that releasing or completing a past-expiry reservation follows it. Today no such rule exists to test.
