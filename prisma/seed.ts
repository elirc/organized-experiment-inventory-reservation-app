/**
 * Seeds a minimal learning dataset so the app has realistic roles, products,
 * reservations, and alerts. This script is called by Prisma's seed command and
 * uses the same services' expectations encoded in prisma/schema.prisma. A junior
 * engineer often seeds inconsistent counters that don't match reservation totals.
 */

import { AlertStatus, PrismaClient, ReservationStatus, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const owner = await prisma.user.upsert({
    where: { email: "owner@corner-store.test" },
    update: {},
    create: {
      email: "owner@corner-store.test",
      name: "Olivia Owner",
      role: UserRole.OWNER,
      passwordHash: "demo-owner-password",
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: "manager@corner-store.test" },
    update: {},
    create: {
      email: "manager@corner-store.test",
      name: "Mina Manager",
      role: UserRole.MANAGER,
      passwordHash: "demo-manager-password",
    },
  });

  const clerk = await prisma.user.upsert({
    where: { email: "clerk@corner-store.test" },
    update: {},
    create: {
      email: "clerk@corner-store.test",
      name: "Chris Clerk",
      role: UserRole.CLERK,
      passwordHash: "demo-clerk-password",
    },
  });

  const beans = await prisma.product.upsert({
    where: { sku: "BEAN-001" },
    update: {},
    create: {
      sku: "BEAN-001",
      name: "House Coffee Beans",
      description: "1 lb bag",
      onHandQuantity: 18,
      reservedQuantity: 4,
      reorderPoint: 8,
    },
  });

  await prisma.product.upsert({
    where: { sku: "TEA-002" },
    update: {},
    create: {
      sku: "TEA-002",
      name: "Earl Grey Tea",
      description: "20 sachets",
      onHandQuantity: 12,
      reservedQuantity: 0,
      reorderPoint: 4,
    },
  });

  await prisma.inventoryReservation.upsert({
    where: { code: "RES-1001" },
    update: {},
    create: {
      code: "RES-1001",
      customerName: "Taylor Reed",
      customerEmail: "taylor@example.com",
      status: ReservationStatus.ACTIVE,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      createdByUserId: clerk.id,
      lines: {
        create: [
          {
            productId: beans.id,
            quantity: 4,
            productSnapshotSku: beans.sku,
            productSnapshotName: beans.name,
          },
        ],
      },
    },
  });

  await prisma.inventoryAlert.upsert({
    where: { productId: beans.id },
    update: {
      message: `${beans.name} is at or below the reorder point.`,
      openedAt: new Date(),
      lastSeenAt: new Date(),
      status: AlertStatus.OPEN,
    },
    create: {
      productId: beans.id,
      status: AlertStatus.OPEN,
      message: `${beans.name} is at or below the reorder point.`,
      openedAt: new Date(),
      lastSeenAt: new Date(),
    },
  });

  console.log({
    owner: owner.email,
    manager: manager.email,
    clerk: clerk.email,
    productCount: 2,
    seededAlertFor: beans.sku,
  });
}

main()
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
