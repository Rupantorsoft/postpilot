"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { withBase } from "@/lib/base-path";
import { translateAuthError } from "@/lib/auth/errors";
import { parseAuthHash } from "@/lib/auth/hash";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { SHARED_SESSION } from "@/lib/supabase/session-cookie";

export function HashHandler({ next }: { next: string }) {
  const [error, setError] = useState<string | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const parsed = parseAuthHash(window.location.hash);
    // Strip tokens from the address bar and history straight away.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);

    (async () => {
      if (parsed.kind === "error") {
        setError(translateAuthError({ code: parsed.errorCode ?? parsed.error, description: parsed.description }));
        return;
      }
      if (SHARED_SESSION) {
        // An old link or page handed over a session of its own. Only the shared login counts.
        window.location.replace(withBase(`/auth/continue${next ? `?next=${encodeURIComponent(next)}` : ""}`));
        return;
      }
      const supabase = getBrowserSupabase();
      if (parsed.kind === "session") {
        const { error: err } = await supabase.auth.setSession({
          access_token: parsed.accessToken,
          refresh_token: parsed.refreshToken,
        });
        if (err) {
          setError(translateAuthError(err));
          return;
        }
      } else {
        // No tokens: maybe the user is already signed in (e.g. reloaded the page).
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          setError("লগইন লিংকটি সম্পূর্ণ নয় বা মেয়াদ শেষ হয়ে গেছে। আবার লগইন করুন।");
          return;
        }
      }
      const target = parsed.kind === "session" && parsed.type === "recovery" ? "/auth/reset/update" : next;
      const qs = target ? `?next=${encodeURIComponent(target)}` : "";
      window.location.replace(withBase(`/auth/continue${qs}`));
    })();
  }, [next]);

  if (error) {
    return (
      <AuthShell title="লগইন করা যায়নি">
        <div className="space-y-5 text-center">
          <p className="notice-error" role="alert">
            {error}
          </p>
          <Link href="/login" className="btn-primary w-full py-3">
            লগইন পেজে ফিরে যান
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="লগইন হচ্ছে…">
      <p className="text-center text-fg-3" aria-live="polite" role="status">
        একটু অপেক্ষা করুন, আপনার অ্যাকাউন্ট প্রস্তুত করা হচ্ছে…
      </p>
    </AuthShell>
  );
}
