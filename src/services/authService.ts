/**
 * Owns login behavior: credential lookup, session creation, and audit logging.
 * app/api/auth/login/route.ts calls login(), which uses user/session/audit
 * repositories. A junior engineer often mixes cookie mutation with user lookup
 * and forgets to record who logged in or how the session was created.
 */

import { randomUUID } from "node:crypto";

import { AuditAction } from "@prisma/client";

import { AuthorizationError } from "@/lib/http/errors";
import type { LoginInput } from "@/lib/validation/authSchemas";
import { auditLogRepository } from "@/repositories/auditLogRepository";
import { sessionRepository } from "@/repositories/sessionRepository";
import { userRepository } from "@/repositories/userRepository";

const SESSION_TTL_MS = 1000 * 60 * 60 * 8;

export const authService = {
  async login(input: LoginInput) {
    const user = await userRepository.findActiveByEmail(input.email);

    // ⚠️ SENIOR NOTE: This demo compares plaintext for teaching simplicity; in a
    // real system, this exact spot must use a slow password hash verification.
    if (!user || user.passwordHash !== input.password) {
      throw new AuthorizationError("Invalid email or password");
    }

    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    const session = await sessionRepository.create(user.id, randomUUID(), expiresAt);

    await auditLogRepository.create({
      actorUserId: user.id,
      action: AuditAction.LOGIN,
      entityType: "Session",
      entityId: session.id,
      summary: `User ${user.email} created a new session`,
    });

    return {
      token: session.token,
      expiresAt,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  },
};
