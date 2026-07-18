# Domain Model

```mermaid
erDiagram
  User ||--o{ Session : creates
  User ||--o{ InventoryReservation : creates
  User ||--o{ InventoryReservation : releases
  User ||--o{ InventoryReservation : completes
  User ||--o{ AuditLog : writes
  Product ||--o{ ReservationLine : appears_in
  InventoryReservation ||--|{ ReservationLine : contains
  Product ||--o| InventoryAlert : has_current_alert
```

## Entities

- `User`
  Schema/model file: `prisma/schema.prisma` model `User`
  Primary service owner: `src/services/authService.ts` via `authService.login()`
  Notes: The role on `User` is the root of route-level authorization in `src/lib/permissions/roles.ts`.

- `Session`
  Schema/model file: `prisma/schema.prisma` model `Session`
  Primary service owner: `src/services/authService.ts` via `authService.login()`
  Notes: Session lookup is re-verified on every request in `src/lib/auth/session.ts`.

- `Product`
  Schema/model file: `prisma/schema.prisma` model `Product`
  Primary service owner: `src/services/inventoryService.ts`
  Notes: `onHandQuantity` and `reservedQuantity` are both stored so reads stay cheap and reservation math stays explicit.

- `InventoryReservation`
  Schema/model file: `prisma/schema.prisma` model `InventoryReservation`
  Primary service owner: `src/services/reservationService.ts`
  Notes: Status transitions are restricted in `releaseReservation()` and `completeReservation()`.

- `ReservationLine`
  Schema/model file: `prisma/schema.prisma` model `ReservationLine`
  Primary service owner: `src/services/reservationService.ts`
  Notes: Snapshot fields preserve the product label even if the product later changes.

- `InventoryAlert`
  Schema/model file: `prisma/schema.prisma` model `InventoryAlert`
  Primary service owner: `src/services/alertService.ts` and `src/services/alerts/lowStockAlertService.ts`
  Notes: There is one current alert row per product, with status moving between `OPEN` and `RESOLVED`.

- `AuditLog`
  Schema/model file: `prisma/schema.prisma` model `AuditLog`
  Primary service owner: shared across `src/services/authService.ts`, `src/services/inventoryService.ts`, `src/services/reservationService.ts`, and `src/services/alertService.ts`
  Notes: Audit writes are intentionally kept inside the same transactions as domain mutations where possible.
