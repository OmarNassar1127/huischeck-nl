"use client";

import { type FormEvent, useState } from "react";
import { Button, Field, TextInput } from "@/components/form";
import { LogoMark } from "@/components/icons";
import { Banner } from "@/components/ui";

/** The sign-in card. Posts to /api/auth/login, then does a full navigation
 *  to "/" so middleware and the (app) layout re-run with the new cookie. */
export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        window.location.assign("/");
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      setError(data?.error ?? "Sign-in failed. Please try again.");
      setLoading(false);
    } catch {
      setError("Could not reach the server. Check your connection.");
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <LogoMark />
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Sign in to huischeck
          </h1>
          <p className="mt-1 text-sm text-ink-soft">
            Property due-diligence — sign in to continue.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-sm sm:p-6"
      >
        {error && <Banner tone="error">{error}</Banner>}

        <Field label="Username" htmlFor="username">
          <TextInput
            id="username"
            name="username"
            autoComplete="username"
            autoFocus
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </Field>

        <Field label="Password" htmlFor="password">
          <TextInput
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>

        <Button type="submit" loading={loading} className="w-full">
          Sign in
        </Button>
      </form>
    </div>
  );
}
