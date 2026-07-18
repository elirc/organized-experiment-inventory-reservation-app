/**
 * Encapsulates user lookups for auth and auditing workflows.
 * authService.ts and session helpers call these repository functions, and Prisma
 * client queries stay here instead of leaking into routes. A junior engineer
 * often couples login logic directly to Prisma and makes it hard to test.
 */

import { prisma } from "@/lib/prisma/client";

export const userRepository = {
  findActiveByEmail(email: string) {
    return prisma.user.findFirst({
      where: {
        email,
        isActive: true,
      },
    });
  },
  findActiveById(id: string) {
    return prisma.user.findFirst({
      where: {
        id,
        isActive: true,
      },
    });
  },
};
