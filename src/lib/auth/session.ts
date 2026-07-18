/**
 * Resolves the current signed-in user from the session cookie for routes and
 * server-rendered pages. Route guards and page loaders call these functions,
 * which in turn call sessionRepository and userRepository. A junior engineer
 * often trusts a cookie payload directly instead of reloading the user record.
 */

import { cookies } from "next/headers";

import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";
import { AuthenticationError } from "@/lib/http/errors";
import { sessionRepository } from "@/repositories/sessionRepository";
import type { SessionUser } from "@/types/auth";

function mapSessionUser(session: Awaited<ReturnType<typeof sessionRepository.findValidByToken>>): SessionUser | null {
  if (!session?.user?.isActive) {
    return null;
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role,
  };
}

export async function getSessionUser() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  // ⚠️ SENIOR NOTE: The cookie only carries an opaque token; the active user is
  // always reloaded so disabled accounts stop working without a client change.
  const session = await sessionRepository.findValidByToken(token);
  return mapSessionUser(session);
}

export async function requireSessionUser() {
  const user = await getSessionUser();

  if (!user) {
    throw new AuthenticationError();
  }

  return user;
}
