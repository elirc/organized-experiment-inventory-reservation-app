/**
 * Shared dashboard shell that renders navigation and the signed-in operator.
 * app/dashboard/layout.tsx calls this component, and route-specific pages place
 * content inside it. A junior engineer often duplicates layout chrome per page
 * and then role-aware navigation gets inconsistent fast.
 */

import type { ReactNode } from "react";

import { TopNav } from "@/components/layout/top-nav";
import type { SessionUser } from "@/types/auth";

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-ink/10 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-6 py-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-display text-2xl text-ink">Stockhold HQ</p>
            <p className="text-sm text-ink/70">
              Inventory reservation controls for a single-store operation
            </p>
          </div>

          <div className="rounded-2xl bg-sand/70 px-4 py-3 text-sm shadow-card">
            <p className="font-semibold">{user.name}</p>
            <p className="text-ink/70">
              {user.email} · {user.role}
            </p>
          </div>
        </div>

        <TopNav user={user} />
      </header>

      <main className="mx-auto max-w-7xl px-6 py-10">{children}</main>
    </div>
  );
}
