"use client";

/**
 * Sets up React Query once for the client-side operational dashboards.
 * app/layout.tsx renders this provider around the app, and hooks in src/hooks/*
 * rely on the query client configured here. A junior engineer often recreates a
 * QueryClient on every render and silently blows away cache state.
 */

import { ReactNode, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";

import { makeQueryClient } from "@/lib/query/query-client";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => makeQueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
