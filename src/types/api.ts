import type { AlertStatus, ReservationStatus, UserRole } from "@prisma/client";

export type ProductDto = {
  id: string;
  sku: string;
  name: string;
  description?: string | null;
  onHandQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  reorderPoint: number;
  isActive: boolean;
  updatedAt: string | Date;
};

export type ReservationDto = {
  id: string;
  code: string;
  customerName: string;
  customerEmail?: string | null;
  notes?: string | null;
  status: ReservationStatus;
  expiresAt: string | Date;
  createdAt: string | Date;
  createdBy: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
  } | null;
  lines: Array<{
    id: string;
    productId: string;
    quantity: number;
    productSnapshotName: string;
    productSnapshotSku: string;
    product: ProductDto;
  }>;
};

export type AlertDto = {
  id: string;
  status: AlertStatus;
  message: string;
  openedAt?: string | Date | null;
  resolvedAt?: string | Date | null;
  lastSeenAt: string | Date;
  product: ProductDto;
};

export type SessionUserDto = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
};
