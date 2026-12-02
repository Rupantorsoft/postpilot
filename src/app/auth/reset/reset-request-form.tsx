"use client";

import Link from "next/link";
import { useState } from "react";
import { translateAuthError } from "@/lib/auth/errors";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { withBase } from "@/lib/base-path";

export function ResetRequestForm({ initialEmail }: { initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setState("sending");
    const redirectTo = `${window.location.origin}${withBase("/auth/callback")}?next=${encodeURIComponent("/auth/reset/update")}`;
    const { error: err } = await getBrowserSupabase().auth.resetPasswordForEmail(email.trim(), { redirectTo });
    if (err) {
      setError(translateAuthError(err));
      setState("idle");
      return;
    }
    setState("sent");
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div aria-live="polite" className="empty:hidden">
        {state === "sent" && (
          <p className="notice-success">
            এই ইমেইলে অ্যাকাউন্ট থাকলে একটি রিসেট লিংক পাঠানো হয়েছে। ইনবক্স (এবং স্প্যাম ফোল্ডার) দেখুন।
          </p>
        )}
        {error && (
          <p className="notice-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="email" className="form-label">
          ইমেইল
        </label>
        <input id="email" type="email" autoComplete="email" required className="form-field" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <button type="submit" className="btn-primary w-full py-3" disabled={state === "sending" || !email}>
        {state === "sending" ? "পাঠানো হচ্ছে…" : "রিসেট লিংক পাঠান"}
      </button>
      <p className="text-center text-sm">
        <Link href="/login" className="text-accent hover:text-accent">
          লগইন পেজে ফিরে যান
        </Link>
      </p>
    </form>
  );
}
