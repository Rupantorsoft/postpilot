"use client";

import Link from "next/link";
import { useState } from "react";
import { translateAuthError } from "@/lib/auth/errors";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { withBase } from "@/lib/base-path";

export function UpdatePasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।");
    if (password !== confirm) return setError("দুটি পাসওয়ার্ড মেলেনি।");
    setBusy(true);
    const supabase = getBrowserSupabase();
    const { data: session } = await supabase.auth.getSession();
    if (!session.session) {
      setBusy(false);
      return setError("রিসেট লিংকের মেয়াদ শেষ হয়ে গেছে। আবার রিসেট লিংক নিন।");
    }
    const { data, error: err } = await supabase.auth.updateUser({ password });
    if (err) {
      setBusy(false);
      return setError(translateAuthError(err));
    }
    const email = data.user?.email ?? "";
    await supabase.auth.signOut();
    window.location.replace(withBase(`/login?reset=1${email ? `&email=${encodeURIComponent(email)}` : ""}`));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div aria-live="polite" className="empty:hidden">
        {error && (
          <p className="notice-error" role="alert">
            {error}{" "}
            {error.includes("রিসেট লিংক") && (
              <Link href="/auth/reset" className="underline">
                নতুন লিংক নিন
              </Link>
            )}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="password" className="form-label">
          নতুন পাসওয়ার্ড
        </label>
        <input id="password" type="password" autoComplete="new-password" minLength={8} required className="form-field" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div>
        <label htmlFor="confirm" className="form-label">
          আবার লিখুন
        </label>
        <input id="confirm" type="password" autoComplete="new-password" minLength={8} required className="form-field" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
        {busy ? "সেভ হচ্ছে…" : "পাসওয়ার্ড সেভ করুন"}
      </button>
    </form>
  );
}
