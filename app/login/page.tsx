import { redirect } from "next/navigation";

import { LoginForm } from "@/components/login-form";
import { getSessionUser } from "@/lib/auth/session";

export default async function LoginPage() {
  const user = await getSessionUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-6xl items-center gap-12 px-6 py-16 lg:grid-cols-[1.1fr_0.9fr]">
      <section>
        <p className="text-sm uppercase tracking-[0.25em] text-pine">Inventory Reservation App</p>
        <h1 className="mt-4 font-display text-5xl leading-tight text-ink">
          Hold stock confidently without hiding the backend rules.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-ink/70">
          This demo uses explicit service, repository, validation, and RBAC layers so you can trace every decision from the UI back to the database boundary.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <div className="rounded-3xl bg-white p-5 shadow-card">
            <p className="font-semibold">Owner</p>
            <p className="mt-2 text-sm text-ink/70">owner@corner-store.test / demo-owner-password</p>
          </div>
          <div className="rounded-3xl bg-white p-5 shadow-card">
            <p className="font-semibold">Manager</p>
            <p className="mt-2 text-sm text-ink/70">manager@corner-store.test / demo-manager-password</p>
          </div>
          <div className="rounded-3xl bg-white p-5 shadow-card">
            <p className="font-semibold">Clerk</p>
            <p className="mt-2 text-sm text-ink/70">clerk@corner-store.test / demo-clerk-password</p>
          </div>
        </div>
      </section>

      <section className="rounded-[2rem] bg-white p-8 shadow-card">
        <h2 className="font-display text-3xl">Sign in</h2>
        <p className="mt-3 text-sm text-ink/70">
          Session auth is cookie-backed and enforced again on every route.
        </p>
        <div className="mt-6">
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
