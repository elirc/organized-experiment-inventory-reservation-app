# Guided Reading Path

## How to use this path

Read the thirteen steps in order. Each step names one file, what to look for, and what to trace next. Every `file:line` reference in this folder was checked against the current source. Line numbers drift when code changes, so if a reference looks wrong, search for the function name and update the number.

The second half of this document, "Exercise ladder", turns the path into Goal + **Check** exercises. Some checks were actually run while these docs were written. Each check says whether it was run and what happened.

> **Scope and honesty cap.** The original request for these docs was a 5–7x word expansion. The codebase is small: 12 exported route handlers in 10 route files, 5 service files, 6 repositories, a 161-line Prisma schema, and 4 Vitest tests. The expansion stops at the point where more text would repeat the same evidence, so it lands at about 2.4x the original (5,814 → about 14,100 words across these ten files), not 5–7x. Nothing was added to fill space. Findings that contradict earlier claims in these docs are marked **Correction** where they appear.

> **Sibling implementation.** `organized-experiment-inventory-reservation-app-ww37` solves the same problem with an in-memory repository and header-based mock auth. It has no Prisma and no transactions, which makes it a useful contrast to the serializable-transaction design here. Its code is different, so do not assume that anything said here also applies there.

## Step 1 — `prisma/schema.prisma`
**Why read this:** It defines the nouns and lifecycle enums that the rest of the codebase is forced to respect.
**What to look for:** `Product.onHandQuantity`, `Product.reservedQuantity`, `InventoryReservation.status`, and `InventoryAlert.status`.
**What to trace:** `src/services/inventoryService.ts` and `src/services/reservationService.ts` rely on these fields; `prisma/seed.ts` creates example rows that match the schema.
**What a junior would likely miss:** Storing both `onHandQuantity` and `reservedQuantity` means every state transition must update both counters carefully.
**Also notice:** The schema declares no database-level guard that keeps `0 <= reservedQuantity <= onHandQuantity` (`prisma/schema.prisma:79-84`). The invariant exists only in service code. `ReservationStatus` includes `EXPIRED` (`prisma/schema.prisma:26`), but no code ever writes that value. See Step 10.

## Step 2 — `src/lib/permissions/roles.ts`
**Why read this:** This is the single permission matrix for the whole app.
**What to look for:** `permissions`, `hasPermission()`, and `canViewAllReservations()`.
**What to trace:** `src/lib/http/request-context.ts` calls `hasPermission()`, and `src/components/layout/top-nav.tsx` uses the same matrix for navigation visibility.
**What a junior would likely miss:** UI hiding is not security; the important callers are the route guards, not the nav.
**Correction:** `canViewAllReservations()` (`src/lib/permissions/roles.ts:28-30`) has no callers anywhere in `app/` or `src/`. Reservation scoping hardcodes `actor.role === "CLERK"` in `src/repositories/reservationRepository.ts:33` and `:42`. Two client components also rebuild role logic from string comparisons instead of calling `hasPermission()`: `src/components/inventory/reservation-panel.tsx:43` and `src/components/inventory/product-panel.tsx:29`. So the claim that this file is the single matrix holds for server-side route checks. It does not hold for every role decision in the codebase.

## Step 3 — `src/lib/auth/session.ts`
**Why read this:** It shows how the cookie-backed session becomes an application actor.
**What to look for:** `getSessionUser()` and `requireSessionUser()`.
**What to trace:** `app/api/auth/me/route.ts`, `src/lib/http/request-context.ts`, and `src/lib/auth/pageAccess.ts` call into this file; it calls `src/repositories/sessionRepository.ts`.
**What a junior would likely miss:** The cookie value is not trusted directly; the session row and active user are reloaded.

## Step 4 — `src/lib/http/request-context.ts`
**Why read this:** This is the route-level auth gate that runs before services.
**What to look for:** `buildRequestContext()`.
**What to trace:** `app/api/inventory/products/route.ts`, `app/api/reservations/route.ts`, and `app/api/alerts/reconcile/route.ts` all pass through this function.
**What a junior would likely miss:** Permission checks happen before any repository read to avoid leaking existence or data through side effects.
**Verified detail:** There are 12 exported route handlers. Ten of them call `buildRequestContext()`, one per handler: every handler under `app/api/inventory`, `app/api/reservations`, and `app/api/alerts`. `app/api/auth/me/route.ts:10-12` calls `requireSessionUser()` directly because it needs no permission. `app/api/auth/login/route.ts` is public by design. In every handler that parses a body, the permission check runs before `parseJsonBody()`. For example, `app/api/reservations/route.ts:22` comes before `:23`. So a clerk sending a malformed body to a manager-only route gets `403`, not `422`.

## Step 5 — `src/lib/validation/reservationSchemas.ts`
**Why read this:** It shows the input boundary for the most stateful workflow in the app.
**What to look for:** `createReservationSchema`, the duplicate-product `superRefine()`, and `reservationLifecycleSchema`.
**What to trace:** `app/api/reservations/route.ts`, `app/api/reservations/[reservationId]/release/route.ts`, and `app/api/reservations/[reservationId]/complete/route.ts`.
**What a junior would likely miss:** Validation is enforcing real business assumptions, not just field types.

## Step 6 — `src/repositories/productRepository.ts`
**Why read this:** It is the narrow database boundary for products and stock counters.
**What to look for:** `list()`, `findByIds()`, `adjustReservedQuantity()`, and `adjustOnHandAndReserved()`.
**What to trace:** `src/services/inventoryService.ts`, `src/services/reservationService.ts`, and `src/services/alertService.ts` call this file.
**What a junior would likely miss:** Counter mutation helpers are intentionally small so transaction control stays in services, not repositories.
**Also notice:** `adjustReservedQuantity()` uses Prisma's atomic `increment` (`src/repositories/productRepository.ts:67-69`), so the counter write itself never loses an update. However, the availability check that decides whether the write is allowed runs earlier, in the service (`src/services/reservationService.ts:115-125`), against a value read at `:97-100`. That is a read-then-write. The only thing that stops two concurrent holds from both passing the check is the `Serializable` isolation level at `:182-184`. The `where` clause has no conditional guard such as "only if `reservedQuantity + delta <= onHandQuantity`".

## Step 7 — `src/repositories/reservationRepository.ts`
**Why read this:** It shows where clerk-specific visibility is actually enforced in data access.
**What to look for:** `listVisible()`, `findVisibleById()`, and the shared `reservationInclude`.
**What to trace:** `src/services/reservationService.ts` calls every function here.
**What a junior would likely miss:** Returning a relation-rich shape once is better than issuing follow-up queries later from the service or UI.

## Step 8 — `src/services/alerts/lowStockAlertService.ts`
**Why read this:** It is the shared side-effect handler for product and reservation stock changes.
**What to look for:** `syncLowStockAlertForProduct()`.
**What to trace:** `src/services/inventoryService.ts`, `src/services/reservationService.ts`, and `src/services/alertService.ts` call into this file; it calls `src/repositories/alertRepository.ts`.
**What a junior would likely miss:** Low-stock state is part of the write workflow, not just a read-time calculation.
**Also notice:** The function never returns early. A product that is not low still gets a `RESOLVED` row upserted, with `resolvedAt: now` (`src/services/alerts/lowStockAlertService.ts:56-66`). That has two effects. First, every product, including one that was never low, ends up with an alert row after its first stock write. Second, `resolvedAt` moves forward on every call even when nothing changed. The audit rows stay idempotent because they are written only on an actual transition (`:43` and `:68`).

## Step 9 — `src/services/inventoryService.ts`
**Why read this:** It demonstrates a clean CRUD-style service with cross-cutting side effects.
**What to look for:** `createProduct()` and `updateProduct()`.
**What to trace:** `app/api/inventory/products/route.ts` and `app/api/inventory/products/[productId]/route.ts` call this file; it calls `src/repositories/productRepository.ts`, `src/services/alerts/lowStockAlertService.ts`, and `src/repositories/auditLogRepository.ts`.
**What a junior would likely miss:** Inventory updates are not simple CRUD because they can invalidate active reservations or alert state.

## Step 10 — `src/services/reservationService.ts`
**Why read this:** This is the most important domain file in the project.
**What to look for:** `createReservation()`, `releaseReservation()`, `completeReservation()`, and `getVisibleReservationOrThrow()`.
**What to trace:** `app/api/reservations/route.ts` and the reservation lifecycle routes call this file; it calls both repositories plus `src/services/alerts/lowStockAlertService.ts`.
**What a junior would likely miss:** The transaction boundary is the design, not an implementation detail.
**Also notice:**
- `releaseReservation()` and `completeReservation()` check `status !== ACTIVE` (`:196-198` and `:256-258`) and then write with `updateLifecycle()`. That write filters by `id` only (`src/repositories/reservationRepository.ts:86-90`), not by `id AND status = ACTIVE`. Double-release protection therefore depends on the `Serializable` transaction, not on a conditional update.
- Nothing reads `expiresAt` after creation. A reservation past its `expiresAt` stays `ACTIVE` and keeps its stock reserved until a manager releases it by hand. `EXPIRED` is never assigned.
- A serialization failure from PostgreSQL is not an `AppError`, so `withRouteHandler()` turns it into a generic `500 INTERNAL_ERROR` (`src/lib/http/route-helpers.ts:59`). No retry exists.

## Step 11 — `app/api/reservations/route.ts`
**Why read this:** It is the cleanest example of the request edge delegating into deeper layers.
**What to look for:** `GET` versus `POST` and how little logic stays in the route.
**What to trace:** It calls `src/lib/http/request-context.ts`, `src/lib/validation/reservationSchemas.ts`, and `src/services/reservationService.ts`.
**What a junior would likely miss:** Route handlers should assemble context and validation, not own business decisions.

## Step 12 — `src/hooks/useReservations.ts`
**Why read this:** It shows how the UI talks to the backend without embedding business logic.
**What to look for:** `useCreateReservation()`, `useReleaseReservation()`, and `useCompleteReservation()`.
**What to trace:** `src/components/inventory/reservation-panel.tsx` calls this file, and the hooks call `app/api/reservations/*`.
**What a junior would likely miss:** Cache invalidation across reservations, products, and alerts is part of the workflow contract.

## Step 13 — `src/components/inventory/reservation-panel.tsx`
**Why read this:** It is where backend concepts become a usable operator flow.
**What to look for:** `handleCreateReservation()` and the conditional lifecycle buttons.
**What to trace:** It calls `src/hooks/useReservations.ts`, `src/hooks/useProducts.ts`, and `src/hooks/useCurrentUser.ts`.
**What a junior would likely miss:** The component should reflect permissions and state, but it should not invent the rules itself.
**Correction:** The component does invent the rule. It computes `canManageLifecycle = user?.role === "OWNER" || user?.role === "MANAGER"` at `src/components/inventory/reservation-panel.tsx:43` instead of calling `hasPermission(user.role, "manageReservationLifecycle")`. Today the two agree. If someone later adds a role to `manageReservationLifecycle` in `roles.ts`, the button stays hidden for that role while the API allows it. Security is unaffected because the server still checks, but the UI goes out of sync. The same pattern appears at `product-panel.tsx:29`.

---

## Exercise ladder

Each rung has a **Goal** and a **Check**. A check marked *(run)* was executed while these docs were written. One marked *(not run)* needs installed dependencies or a database, and none were installed.

### How the "(run)" checks were executed

The repo's tests use Vitest, which is not installed. To get evidence without installing anything, the real service, repository, and permission source files from `git archive HEAD` were loaded with Node 22's `--experimental-transform-types` flag. A small `module.register()` resolve hook mapped `@/x` to `src/x.ts` and replaced `@prisma/client` with a stub. The stub holds the enum objects copied from `prisma/schema.prisma` and a `PrismaClient` whose `$transaction(fn, options)` records `options` and then calls `fn(fakeTx)`. `fakeTx` is an in-memory `Map` that implements only `inventoryAlert.findUnique/upsert`, `auditLog.create`, `product.findMany`, and `inventoryReservation.findFirst`. The harness lives outside the repo. Node rejected plain `--experimental-strip-types` because `src/lib/http/errors.ts:9-14` uses TypeScript parameter properties. All 7 harness checks passed: 6 are listed in `docs/learning/testing-rationale.md`, and the seventh is the guard-removal check described there.

### Rung 1 — Read the permission matrix
**Goal:** Name every permission each role holds without looking at the UI.
**Check (run):** The harness iterated `Object.keys(permissions)` × `["OWNER","MANAGER","CLERK"]` through the real `hasPermission()`. Result: OWNER and MANAGER hold all 7 permissions. CLERK holds exactly `viewInventory`, `createReservation`, and `viewReservation`. This matches `docs/architecture/auth-and-permissions.md`.

### Rung 2 — Find the auth gate for every route
**Goal:** For each file under `app/api`, write down which permission it requests and on which line.
**Check (run):** `grep -rn "buildRequestContext(" app/api` returns 10 call sites, one in each of the 10 non-auth handlers. The table in `docs/architecture/auth-and-permissions.md` lists them.

### Rung 3 — Seed sanity
**Goal:** Decide whether the seeded alert is consistent with the alert rule.
**Check (run):** `BEAN-001` is seeded with `onHandQuantity: 18`, `reservedQuantity: 4`, and `reorderPoint: 8` (`prisma/seed.ts:53-55`). Available stock is 14, and 14 ≤ 8 is false. So the `OPEN` alert seeded at `prisma/seed.ts:95-110` contradicts `syncLowStockAlertForProduct()`, which would resolve it.

### Rung 4 — Reconcile idempotency
**Goal:** Predict what a second identical reconcile run changes.
**Check (run):** Two `reconcileAlerts()` calls were run against one healthy product (`TEA-002` values). Both runs wrote `ALERT_RECONCILED` (`src/services/alertService.ts:52-61`), and neither wrote `ALERT_OPENED` or `ALERT_RESOLVED`. Between the runs, `resolvedAt` changed. Conclusion: the audit trail for transitions is idempotent, but the alert row is not byte-stable. The `force` flag changes only the audit summary text (`:57`), as the run showed: "...executed" versus "...executed with force flag".

### Rung 5 — Isolation levels
**Goal:** List which `$transaction` calls pass `isolationLevel: Serializable`.
**Check (run):** The stub recorded the options. `releaseReservation`, `completeReservation`, and `updateProduct` each passed `{ isolationLevel: "Serializable" }`. `reconcileAlerts` passed nothing, so it uses PostgreSQL's default, READ COMMITTED. By reading the code, `createReservation` (`:182-184`) and `createProduct` (`src/services/inventoryService.ts:53-55`) also pass Serializable.

### Rung 6 — Oversell under concurrency
**Goal:** Explain what stops two clerks from each reserving the last 5 units at the same moment.
**Check (not run, needs PostgreSQL):** Both transactions read the product, then both `UPDATE` the same row. Under PostgreSQL SERIALIZABLE, the second writer should fail with a serialization error, which Prisma surfaces as an error with code `P2034`. Because that error is not an `AppError`, the client gets `500`, not `409`. To verify, run two `POST /api/reservations` requests concurrently against a seeded database and look for one `200` and one `500`.

### Rung 7 — Double release
**Goal:** Show which line rejects a second release when the two requests are sequential.
**Check (by reading):** `src/services/reservationService.ts:196-198`. `tests/reservation-service-transition.test.ts` covers the case where the reservation is already `COMPLETED`. When the two releases are concurrent, Rung 6 applies instead.

### Rung 8 — Expiry
**Goal:** Find the code that moves an `ACTIVE` reservation to `EXPIRED`.
**Check (run, by search):** Searching `app/`, `src/`, and `prisma/` for `EXPIRED` matches only the enum declaration at `prisma/schema.prisma:26`. No such code exists. Write down what an expiry job would need: a filter on `status = ACTIVE AND expiresAt < now()`, which `@@index([status, expiresAt])` at `prisma/schema.prisma:114` already supports. It would also need the same counter decrement as release, and a conditional status update.

### Rung 9 — Stale absolute writes from the UI
**Goal:** Explain why "Receive 1 unit" can erase a completed sale.
**Check (by reading):** `product-panel.tsx:96` sends `onHandQuantity: product.onHandQuantity + 1`, an absolute value computed from React Query's cache. `src/lib/query/query-client.ts:7-8` sets `staleTime: 20_000` and `refetchOnWindowFocus: false`. The server guard at `src/services/inventoryService.ts:67-77` only checks the new value against `reservedQuantity`, so a stale `+1` goes through and overwrites any decrement made by `completeReservation()` in the meantime.

### Rung 10 — Write the missing test
**Goal:** Write a test that would have caught one finding above.
**Check (not run):** A good candidate is a route test for `POST /api/reservations/[id]/release` that mocks `$transaction` to reject with a Prisma error whose code is `P2034`, then asserts the status the team decides on (`409` with a retry hint is the usual choice). Today it would return `500`.
