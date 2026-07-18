/**
 * Provides a single Prisma client instance for repositories across the app.
 * Repository files in src/repositories/* import this client, and service files
 * consume repositories so database access stays centralized. A junior engineer
 * often instantiates Prisma per request and accidentally causes connection churn.
 */

import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __prisma__: PrismaClient | undefined;
}

export const prisma =
  global.__prisma__ ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.__prisma__ = prisma;
}
