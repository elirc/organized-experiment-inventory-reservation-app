import type { ReactNode } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { requirePageUser } from "@/lib/auth/pageAccess";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await requirePageUser();

  return <AppShell user={user}>{children}</AppShell>;
}
