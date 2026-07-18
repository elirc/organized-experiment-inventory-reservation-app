/**
 * Provides a tiny typed fetch wrapper for React Query hooks.
 * Client hooks in src/hooks/* call apiFetch(), and components consume the hooks.
 * A junior engineer often forgets to standardize error handling and every hook
 * starts parsing different response shapes.
 */

type ApiSuccess<T> = {
  data: T;
};

type ApiFailure = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

export async function apiFetch<T>(input: RequestInfo | URL, init?: RequestInit) {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const payload = (await response.json()) as ApiSuccess<T> | ApiFailure;

  if (!response.ok || "error" in payload) {
    const message = "error" in payload ? payload.error.message : "Request failed";
    throw new Error(message);
  }

  return payload.data;
}
