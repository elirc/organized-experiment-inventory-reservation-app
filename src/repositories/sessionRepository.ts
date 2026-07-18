/**
 * Owns persistence for session token creation, lookup, and cleanup.
 * authService.ts and src/lib/auth/session.ts call these functions to avoid
 * sprinkling cookie-session persistence rules across the codebase. A junior
 * engineer often forgets to verify expiration at read time and trusts stale rows.
 */

import { prisma } from "@/lib/prisma/client";

export const sessionRepository = {
  create(userId: string, token: string, expiresAt: Date) {
    return prisma.session.create({
      data: {
        userId,
        token,
        expiresAt,
      },
      include: {
        user: true,
      },
    });
  },
  findValidByToken(token: string) {
    return prisma.session.findFirst({
      where: {
        token,
        expiresAt: {
          gt: new Date(),
        },
      },
      include: {
        user: true,
      },
    });
  },
  deleteByToken(token: string) {
    return prisma.session.deleteMany({
      where: {
        token,
      },
    });
  },
};
