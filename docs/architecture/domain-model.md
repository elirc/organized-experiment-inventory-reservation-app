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
  Notes: Audit writes are intentionally kept inside the same transactions as domain mutations where possible. The one exception is the `LOGIN` audit row (`src/services/authService.ts:33-39`), which is written without a transaction client.

## Invariants: who enforces what

The schema is PostgreSQL (`prisma/schema.prisma:11-14`). The table below separates the rules the database enforces from the rules that only service code enforces.

| Invariant | Enforced by the database? | Enforced in code at |
|---|---|---|
| `Product.sku` is unique | yes, `@unique` (`schema.prisma:76`) | — |
| `Session.token` is unique | yes (`:64`) | — |
| `InventoryReservation.code` is unique | yes (`:96`) | generated as `RES-` plus 8 hex characters of a UUID (`reservationService.ts:25-27`) |
| One line per product per reservation | yes, `@@unique([reservationId, productId])` (`:128`) | also rejected earlier by `createReservationSchema` (`reservationSchemas.ts:21-34`) |
| One alert row per product | yes, `@@unique([productId])` (`:144`) | `upsertByProductId()` (`alertRepository.ts:37-61`) |
| `0 <= reservedQuantity` | **no** | release and complete check `reservedQuantity < line.quantity` before decrementing (`reservationService.ts:203-205`, `:269-271`) |
| `reservedQuantity <= onHandQuantity` | **no** | create: availability check (`:115-125`); product PATCH: `onHandQuantity >= reservedQuantity` (`inventoryService.ts:67-77`) |
| `onHandQuantity >= 0` | **no** | Zod `min(0)` on input (`productSchemas.ts:14`, `:22`); complete checks `onHandQuantity < line.quantity` (`reservationService.ts:263-267`) |
| Reservation lines reference active products | **no** (`isActive` is just a column) | create only (`:111-113`). Deactivating a product with active holds is allowed, because `updateProduct()` does not check active lines. |
| Status moves only from `ACTIVE` | **no** | `:196-198`, `:256-258` |
| `expiresAt` in the future | **no** | at creation only (`reservationSchemas.ts:36-44`) |

There are no `CHECK` constraints in the schema and no `prisma/migrations` directory in the repo. Only `schema.prisma` and `seed.ts` are tracked under `prisma/`. A hand-written SQL fix, a seed script, or a future code path that bypasses the services can break any of the "no" rows without the database complaining. That is the "drift" that `alertService.reconcileAlerts()` is described as repairing. Note that reconcile repairs only alert rows. It never recomputes `reservedQuantity` from active `ReservationLine` rows.

## Reservation state machine (as implemented)

```
             createReservation()
                    |
                    v
                 ACTIVE ----releaseReservation()----> RELEASED   (reservedQuantity -= qty)
                    |
                    +------completeReservation()----> COMPLETED  (onHand -= qty, reserved -= qty)

                 EXPIRED   <- declared at schema.prisma:26; no code path writes it
```

- Terminal states: `RELEASED`, `COMPLETED`. Both lifecycle methods throw `ConflictError` (409) unless the current status is `ACTIVE`.
- The guard is a read inside a `Serializable` transaction followed by `updateLifecycle()`. That update has `where: { id }` only (`src/repositories/reservationRepository.ts:86-90`). Against concurrent duplicates it relies on PostgreSQL serialization failure, not on a conditional `WHERE status = 'ACTIVE'`.
- `expiresAt` is display-only after creation. The UI prints it (`src/components/inventory/reservation-panel.tsx:170`). Nothing compares it to the clock. Release and complete both succeed on reservations that are past expiry.

## Alert state machine (as implemented)

`syncLowStockAlertForProduct()` (`src/services/alerts/lowStockAlertService.ts:19-79`) decides the state from `available = onHandQuantity - reservedQuantity` (`:24`):

| Previous row | `available <= reorderPoint` | New row | Audit written |
|---|---|---|---|
| none | yes | `OPEN`, `openedAt = now` | `ALERT_OPENED` |
| `OPEN` | yes | `OPEN`, `openedAt` kept, `lastSeenAt = now` | none |
| `RESOLVED` | yes | `OPEN`, `openedAt` **kept from the old episode** (`:36`), `resolvedAt = null` | `ALERT_OPENED` |
| none | no | `RESOLVED`, `openedAt = null`, `resolvedAt = now` | none |
| `OPEN` | no | `RESOLVED`, `resolvedAt = now` | `ALERT_RESOLVED` |
| `RESOLVED` | no | `RESOLVED`, `resolvedAt` **moved to now** (`:62`) | none |

Two consequences you can see in the data:
- After a product re-enters low stock, `openedAt` still shows when the *first* episode began, because `existingAlert?.openedAt ?? now` reuses the old timestamp. A dashboard that sorts by "open since" will overstate how long the current episode has lasted.
- A product that was never low still gets a row with the message "...recovered above the reorder point." (`:60`). The harness check in `docs/learning/guided-reading-path.md`, Rung 4, confirmed this for `TEA-002`.

## Seed data versus the rules

`prisma/seed.ts` writes rows directly through Prisma, not through the services:
- `BEAN-001`: `onHandQuantity 18`, `reservedQuantity 4`, `reorderPoint 8` (`:53-55`). Available stock is 14, so the product is not low. The seed nevertheless upserts an `OPEN` alert (`:95-110`). The first stock write to beans, or the first reconcile, will flip it to `RESOLVED`. This was confirmed by running the real `reconcileAlerts()` against these values.
- `reservedQuantity: 4` on beans matches the one seeded active reservation line of quantity 4 (`:86`). That counter is consistent.
- `TEA-002` has no alert row until its first sync.

## Snapshot fields

`ReservationLine.productSnapshotSku` and `productSnapshotName` (`schema.prisma:123-124`) are copied from the product at creation (`reservationService.ts:157-158`). `product.update()` (`productRepository.ts:55-60`) cannot change `sku`, because `UpdateProductInput` has no `sku` field (`productSchemas.ts:19-25`). Only the name can drift. The UI renders the snapshot name (`reservation-panel.tsx:181`), not the live one.
