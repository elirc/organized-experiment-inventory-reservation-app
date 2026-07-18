"use client";

/**
 * Login form that creates a cookie-backed session through the auth API.
 * app/login/page.tsx renders this client component, and the route handler then
 * creates the persistent session. A junior engineer often bypasses a real auth
 * endpoint for demos and misses how session state actually enters the app.
 */

import { FormEvent, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { apiFetch } from "@/lib/http/client";

export function LoginForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("manager@corner-store.test");
  const [password, setPassword] = useState("demo-manager-password");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      try {
        await apiFetch("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        router.push("/dashboard");
        router.refresh();
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "Login failed");
      }
    });
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <input
        className="w-full rounded-2xl border border-ink/10 bg-paper/60 px-4 py-3"
        placeholder="Email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <input
        className="w-full rounded-2xl border border-ink/10 bg-paper/60 px-4 py-3"
        placeholder="Password"
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <button
        className="w-full rounded-2xl bg-pine px-4 py-3 font-semibold text-white"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Signing in..." : "Sign in"}
      </button>
      {errorMessage ? <p className="text-sm text-danger">{errorMessage}</p> : null}
    </form>
  );
}
