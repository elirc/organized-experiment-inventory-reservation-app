/**
 * Writes audit records for login, stock changes, reservation lifecycle events,
 * and alert transitions. Service files call this repository after successful
 * mutations so audit behavior is consistent. A junior engineer often logs only
 * happy-path UI events and misses server-side actions or API usage entirely.
 */

import type { AuditAction } from "@prisma/client";

import { prisma } from "@/lib/prisma/client";
import type { DbClient } from "@/lib/prisma/types";

type CreateAuditLogInput = {
  actorUserId?: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
};

export const auditLogRepository = {
  create(input: CreateAuditLogInput, client?: DbClient) {
    return (client ?? prisma).auditLog.create({
      data: {
        actorUserId: input.actorUserId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        summary: input.summary,
        metadataJson: input.metadata ? JSON.stringify(input.metadata) : undefined,
      },
    });
  },
};
