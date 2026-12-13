"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FacebookIcon, GoogleIcon } from "@/components/auth/auth-shell";
import { translateAuthError } from "@/lib/auth/errors";
import { SIGNUP_URL } from "@/lib/env";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { withBase } from "@/lib/base-path";

const PROVIDERS = [
  { id: "google", name: "Google", Icon: GoogleIcon },
  { id: "facebook", name: "Facebook", Icon: FacebookIcon },
] as const;
type Provider = (typeof PROVIDERS)[number]["id"];

type Props = { initialEmail: string; registered: boolean; passwordReset: boolean; accountDeleted: boolean; next: string };

export function LoginForm({ initialEmail, registered, passwordReset, accountDeleted, next }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"password" | Provider | null>(null);

  const continueUrl = `/auth/continue${next ? `?next=${encodeURIComponent(next)}` : ""}`;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy("password");
    const { error: err } = await getBrowserSupabase().auth.signInWithPassword({ email: email.trim(), password });
    if (err) {
      setError(translateAuthError(err));
      setBusy(null);
      return;
    }
    router.replace(continueUrl);
    router.refresh();
  }

  async function onProvider(provider: Provider) {
    setError(null);
    setBusy(provider);
    const redirectTo = `${window.location.origin}${withBase("/auth/callback")}${next ? `?next=${encodeURIComponent(next)}` : ""}`;
    const { error: err } = await getBrowserSupabase().auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (err) {
      setError(translateAuthError(err));
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <div aria-live="polite" className="space-y-3 empty:hidden">
        {registered && <p className="notice-success">অ্যাকাউন্ট তৈরি হয়েছে! লগইন করে শুরু করুন।</p>}
        {passwordReset && <p className="notice-success">পাসওয়ার্ড পরিবর্তন হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।</p>}
        {accountDeleted && <p className="notice-success">আপনার অ্যাকাউন্ট ও সব তথ্য মুছে ফেলা হয়েছে। Post Pilot ব্যবহার করার জন্য ধন্যবাদ।</p>}
        {error && (
          <p className="notice-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <div className="space-y-3">
        {PROVIDERS.map(({ id, name, Icon }) => (
          <button key={id} type="button" onClick={() => onProvider(id)} className="btn-ghost w-full py-3" disabled={busy !== null}>
            <Icon />
            {busy === id ? `${name}-এ নিয়ে যাওয়া হচ্ছে…` : `${name} দিয়ে চালিয়ে যান`}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 text-xs text-fg-4" aria-hidden="true">
        <span className="h-px flex-1 bg-fg/10" /> অথবা ইমেইল দিয়ে <span className="h-px flex-1 bg-fg/10" />
      </div>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="email" className="form-label">
            ইমেইল
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            className="form-field"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label htmlFor="password" className="text-sm font-medium text-fg-2">
              পাসওয়ার্ড
            </label>
            <Link href={`/auth/reset${email ? `?email=${encodeURIComponent(email)}` : ""}`} className="text-sm text-accent hover:text-accent">
              পাসওয়ার্ড ভুলে গেছেন?
            </Link>
          </div>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="form-field"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus={Boolean(initialEmail)}
          />
        </div>
        <button type="submit" className="btn-primary w-full py-3" disabled={busy !== null || !email || !password}>
          {busy === "password" ? "লগইন হচ্ছে…" : "লগইন করুন"}
        </button>
      </form>

      <p className="text-center text-sm text-fg-3">
        নতুন ব্যবহারকারী?{" "}
        <a href={SIGNUP_URL} className="font-semibold text-accent hover:text-accent">
          ফ্রি অ্যাকাউন্ট খুলুন
        </a>
      </p>
    </div>
  );
}
