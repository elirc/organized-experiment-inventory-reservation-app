# Guided Reading Path

## Step 1 — `prisma/schema.prisma`
**Why read this:** It defines the nouns and lifecycle enums that the rest of the codebase is forced to respect.
**What to look for:** `Product.onHandQuantity`, `Product.reservedQuantity`, `InventoryReservation.status`, and `InventoryAlert.status`.
**What to trace:** `src/services/inventoryService.ts` and `src/services/reservationService.ts` rely on these fields; `prisma/seed.ts` creates example rows that match the schema.
**What a junior would likely miss:** Storing both `onHandQuantity` and `reservedQuantity` means every state transition must update both counters carefully.

## Step 2 — `src/lib/permissions/roles.ts`
**Why read this:** This is the single permission matrix for the whole app.
**What to look for:** `permissions`, `hasPermission()`, and `canViewAllReservations()`.
**What to trace:** `src/lib/http/request-context.ts` calls `hasPermission()`, and `src/components/layout/top-nav.tsx` uses the same matrix for navigation visibility.
**What a junior would likely miss:** UI hiding is not security; the important callers are the route guards, not the nav.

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
