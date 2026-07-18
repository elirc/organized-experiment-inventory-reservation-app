# Load-Bearing Files

## `prisma/schema.prisma`
- What it does: Defines the database model, lifecycle enums, and the counter-based stock design.
- What calls it: Prisma Client generation and every repository depend on this schema shape.
- What it calls: Nothing directly, but it constrains `prisma/seed.ts` and all Prisma queries.
- What would break or become insecure if this file were wrong: Stock math, reservation transitions, and alert lifecycle assumptions would all drift.
- What a junior engineer would likely miswrite here: They would collapse `reservedQuantity` into `onHandQuantity` and lose the distinction between held and sold inventory.

## `src/lib/http/request-context.ts`
- What it does: Verifies the signed-in actor and enforces route-level permissions.
- What calls it: `app/api/inventory/products/route.ts`, `app/api/inventory/products/[productId]/route.ts`, `app/api/reservations/route.ts`, `app/api/reservations/[reservationId]/release/route.ts`, `app/api/reservations/[reservationId]/complete/route.ts`, `app/api/alerts/route.ts`, and `app/api/alerts/reconcile/route.ts`.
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
