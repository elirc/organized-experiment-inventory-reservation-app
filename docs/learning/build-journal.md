# Build Journal

## Stage 1 — Project summary and architecture framing
Built: The project frame for a single-store inventory reservation app with holds, releases, completions, and low-stock alerts.
Decision: Keep the app single-tenant and invest instead in explicit RBAC plus clerk-specific reservation scoping.
Why: The product description is a small store, so multi-tenancy would add abstraction without product value.

## Stage 2 — Stack choice
Built: Next.js App Router, TypeScript, Prisma, PostgreSQL, Tailwind, Zod, React Query, and REST route boundaries.
Decision: Use Prisma over Drizzle and REST over tRPC.
Why: `src/services/reservationService.ts` benefits from Prisma relation includes and transaction APIs, and `app/api/*` is easier to teach from than hidden transport layers.

## Stage 3 — Domain model and schema
Built: `User`, `Session`, `Product`, `InventoryReservation`, `ReservationLine`, `InventoryAlert`, and `AuditLog` in `prisma/schema.prisma`.
Decision: Store `onHandQuantity` and `reservedQuantity` on `Product`.
Why: The app needs fast reads and explicit distinction between held stock and sold stock.

## Stage 4 — Auth, permissions, and data access boundaries
Built: `src/lib/auth/session.ts`, `src/lib/auth/pageAccess.ts`, `src/lib/http/request-context.ts`, and `src/lib/permissions/roles.ts`.
Decision: Centralize permission checks before services and scope clerk reservation reads inside `src/repositories/reservationRepository.ts`.
Why: Visibility rules become reviewable in one place instead of spreading across routes and UI.

## Stage 5 — API and validation boundaries
Built: Route helpers in `src/lib/http/route-helpers.ts` and Zod schemas in `src/lib/validation/*`.
Decision: Parse every mutating request body before the service layer.
Why: It keeps services focused on business rules rather than request-shape cleanup.

## Stage 6 — Project structure and providers
Built: `app/layout.tsx`, `src/components/providers.tsx`, `src/lib/http/client.ts`, and `src/hooks/*`.
Decision: Keep React Query in the client hook layer instead of page components.
Why: Cache invalidation belongs near API calls, not scattered through JSX.

## Stage 7 — Core entities and CRUD flows
Built: Product listing and mutation in `src/services/inventoryService.ts`, `src/repositories/productRepository.ts`, and `app/api/inventory/products/*`.
Decision: Block any product patch that would set `onHandQuantity` below `reservedQuantity`.
Why: Active holds must remain represented by real stock.

## Stage 8 — Reservation lifecycle logic
Built: Reservation create, release, and complete flows in `src/services/reservationService.ts`.
Decision: Use serializable transactions around reservation state transitions.
Why: Holds move counters across multiple tables and are the highest-concurrency risk in the app.

## Stage 9 — Operational views
Built: Inventory, reservation, and alert dashboards in `src/components/inventory/*` and `app/dashboard/*`.
Decision: Keep the UI operational and direct instead of abstract.
Why: The main goal is learning to trace backend boundaries through real user flows.

## Stage 10 — Async-style alert workflow
Built: Alert sync on every stock-changing write plus a manual reconciliation route in `app/api/alerts/reconcile/route.ts`.
Decision: Model reconciliation as a first-class route and service instead of an undocumented script.
Why: Recovery workflows should be visible, reviewable, and permissioned.

## Stage 11 — Tests
Built: Focused tests in `tests/` for authorization, validation, invalid transitions, and visibility scoping.
Decision: Prefer a few sharp tests over broad scaffolding.
Why: These are the production failure modes with the highest security and inventory-integrity impact.

## Stage 12 — Documentation
Built: Architecture and learning docs under `docs/architecture/` and `docs/learning/`.
Decision: Anchor every explanation to real paths and function names.
Why: The docs should teach how to read this codebase, not CRUD apps in general.

## Major Decision Log

### Decision: Product counters plus explicit reservation records
Why this matters: The inventory model determines correctness, query cost, and how easy it is to review lifecycle transitions.
Options:
1. Decrement `onHandQuantity` immediately on hold creation.
   Pros: Simpler reads.
   Cons: Releases become awkward and held vs sold stock is blurred.
2. Keep only reservation rows and aggregate availability on every read.
   Pros: Highly normalized.
   Cons: Query cost rises and concurrency reasoning gets harder.
3. Store product counters plus reservation records.
   Pros: Fast reads, explicit lifecycle, transactional updates, and direct alert math.
   Cons: Counter drift is possible if transactions are weak.
Choice: Option 3.
Why chosen over alternatives: It gives the clearest service-layer model in `src/services/reservationService.ts` while keeping inventory reads simple in `src/services/inventoryService.ts`.
Junior/mid/senior differences:
- Junior: Notices that availability is easy to display.
- Mid-level: Notices the tradeoff between normalization and read cost.
- Senior: Notices that the transaction boundary and audit consistency are the real risk.

### Decision: Custom cookie session over a larger auth framework
Why this matters: Auth architecture changes how easy it is to trace session verification and permission checks.
Options:
1. Use a larger auth framework.
   Pros: More features.
   Cons: More indirection for a learning-oriented codebase.
2. Store a custom session row and cookie token.
   Pros: Simple to trace in `app/api/auth/login/route.ts` and `src/lib/auth/session.ts`.
   Cons: Less feature-complete than a mature auth product.
3. Use stateless JWTs.
   Pros: No session table.
   Cons: Harder revocation story and less obvious data access trail for a junior reader.
Choice: Option 2.
Why chosen over alternatives: The learning goal is better served by explicit session persistence and lookup.
Junior/mid/senior differences:
- Junior: Sees where the cookie comes from.
- Mid-level: Notices the separation between route, service, and repository.
- Senior: Notices where real password hashing and revocation would need to evolve.

### Decision: Clerk reservation scoping inside the repository
Why this matters: Data isolation rules are easy to miss if they live in services or UI.
Options:
1. Filter clerk visibility in the React component.
   Pros: Quick to ship.
   Cons: Totally insecure.
2. Filter in the service layer.
   Pros: Better than UI.
   Cons: Repetition risk across list and detail reads.
3. Filter in the repository.
   Pros: Centralized query constraint with one source of truth.
   Cons: The repository API must carry actor context.
Choice: Option 3.
Why chosen over alternatives: `src/repositories/reservationRepository.ts` now scopes both list and detail queries consistently.
Junior/mid/senior differences:
- Junior: Notices the actor parameter feels extra.
- Mid-level: Notices the duplication it avoids.
- Senior: Notices that query-level isolation is the only safe default for future growth.

## PR Slices

### Slice 1 — Schema, auth primitives, and permissions
- Purpose in one sentence: Establish the database model, session flow, and permission matrix before any product logic lands.
- Novel logic files:
  - `prisma/schema.prisma`
  - `src/lib/auth/session.ts`
  - `src/lib/http/request-context.ts`
  - `src/lib/permissions/roles.ts`
  - `src/services/authService.ts`
- Reviewer focus:
  - `prisma/schema.prisma`: verify `Product` and `InventoryReservation` field choices, especially `reservedQuantity` and the reservation status enum.
  - `src/lib/http/request-context.ts`: verify permissions are enforced before service calls.
  - `src/services/authService.ts`: verify session creation and the demo password check are clearly marked as educational.
- Strong reviewer would flag: A missing future note about real password hashing in `src/services/authService.ts`.

### Slice 2 — Product and alert backend flows
- Purpose in one sentence: Add product CRUD plus low-stock alert state that follows stock changes.
- Novel logic files:
  - `src/repositories/productRepository.ts`
  - `src/repositories/alertRepository.ts`
  - `src/services/inventoryService.ts`
  - `src/services/alerts/lowStockAlertService.ts`
  - `src/services/alertService.ts`
  - `app/api/inventory/products/route.ts`
  - `app/api/inventory/products/[productId]/route.ts`
  - `app/api/alerts/route.ts`
  - `app/api/alerts/reconcile/route.ts`
- Reviewer focus:
  - `src/services/inventoryService.ts`: verify `onHandQuantity` cannot move below `reservedQuantity`.
  - `src/services/alerts/lowStockAlertService.ts`: verify alert open and resolve paths both exist.
  - `src/services/alertService.ts`: verify the reconcile job uses one transaction and records an audit row.
- Strong reviewer would flag: Audit writes must share the same transaction client as stock changes.

### Slice 3 — Reservation backend and lifecycle rules
- Purpose in one sentence: Add hold creation, release, completion, and clerk-specific visibility rules.
- Novel logic files:
  - `src/repositories/reservationRepository.ts`
  - `src/services/reservationService.ts`
  - `src/lib/validation/reservationSchemas.ts`
  - `app/api/reservations/route.ts`
  - `app/api/reservations/[reservationId]/route.ts`
  - `app/api/reservations/[reservationId]/release/route.ts`
  - `app/api/reservations/[reservationId]/complete/route.ts`
- Reviewer focus:
  - `src/repositories/reservationRepository.ts`: verify clerk scoping exists in both list and detail queries.
  - `src/services/reservationService.ts`: verify all lifecycle updates occur inside serializable transactions.
  - `src/lib/validation/reservationSchemas.ts`: verify duplicate product lines are rejected before service logic.
- Strong reviewer would flag: A route that checks role permission but forgets identity-based visibility.

### Slice 4 — UI hooks and operator screens
- Purpose in one sentence: Connect the backend to pages that operators can actually use and inspect.
- Novel logic files:
  - `src/lib/http/client.ts`
  - `src/hooks/useProducts.ts`
  - `src/hooks/useReservations.ts`
  - `src/hooks/useAlerts.ts`
  - `src/components/inventory/product-panel.tsx`
  - `src/components/inventory/reservation-panel.tsx`
  - `src/components/inventory/alerts-panel.tsx`
  - `app/dashboard/page.tsx`
  - `app/dashboard/inventory/page.tsx`
  - `app/dashboard/reservations/page.tsx`
  - `app/dashboard/alerts/page.tsx`
- Reviewer focus:
  - `src/hooks/useReservations.ts`: verify cross-resource cache invalidation after lifecycle changes.
  - `src/components/inventory/reservation-panel.tsx`: verify the UI reflects role limitations without owning the actual permission logic.
  - `app/dashboard/alerts/page.tsx`: verify page-level permission protection matches the route-level protection.
- Strong reviewer would flag: UI-only permission hiding without server-side enforcement.

### Slice 5 — Tests and learning docs
- Purpose in one sentence: Lock the key failure modes with tests and explain how to read the codebase.
- Novel logic files:
  - `tests/inventory-route-auth.test.ts`
  - `tests/reservation-schemas.test.ts`
  - `tests/reservation-service-transition.test.ts`
  - `tests/reservation-visibility.test.ts`
  - `docs/architecture/request-lifecycle.md`
  - `docs/learning/flow-traces.md`
  - `docs/learning/testing-rationale.md`
- Reviewer focus:
  - `tests/inventory-route-auth.test.ts`: verify the response shape and status, not just the thrown error class.
  - `tests/reservation-service-transition.test.ts`: verify invalid lifecycle transitions stop before counter updates.
  - `docs/learning/flow-traces.md`: verify every function name and file path matches the real code.
- Strong reviewer would flag: Tests that only prove happy paths while missing the security and integrity boundaries.
