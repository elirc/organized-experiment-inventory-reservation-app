"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { hasPermission } from "@/lib/permissions/roles";
import { cn } from "@/lib/utils";
import type { SessionUser } from "@/types/auth";

const navItems = [
  { href: "/dashboard", label: "Overview", permission: "viewInventory" as const },
  { href: "/dashboard/inventory", label: "Inventory", permission: "viewInventory" as const },
  { href: "/dashboard/reservations", label: "Reservations", permission: "viewReservation" as const },
  { href: "/dashboard/alerts", label: "Alerts", permission: "viewAlerts" as const },
];

export function TopNav({ user }: { user: SessionUser }) {
  const pathname = usePathname();

  return (
    <nav className="mx-auto flex max-w-7xl flex-wrap gap-2 px-6 pb-6">
      {navItems
        .filter((item) => hasPermission(user.role, item.permission))
        .map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-medium",
              pathname === item.href
                ? "bg-pine text-white"
                : "bg-white text-ink shadow-sm ring-1 ring-ink/10 hover:bg-sand/60",
            )}
          >
            {item.label}
          </Link>
        ))}
    </nav>
  );
}
