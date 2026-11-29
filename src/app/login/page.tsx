import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "./login-form";
import { redirect } from "next/navigation";
import { buildExternalLoginUrl, isInAppLogin, safeNextPath } from "@/lib/auth/routes";
import { publicEnv } from "@/lib/env";

export const metadata: Metadata = { title: "লগইন" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  // Production: the login page lives on rupantorsoft.com/saas/postpilot/login/.
  if (!isInAppLogin(publicEnv.loginUrl)) {
    redirect(buildExternalLoginUrl(publicEnv.loginUrl, Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, one(v)]))));
  }

  const email = one(sp.email) ?? "";
  const registered = one(sp.registered) === "1";
  const reset = one(sp.reset) === "1";
  const deleted = one(sp.deleted) === "1";
  const next = safeNextPath(one(sp.next), "");

  return (
    <AuthShell title="Post Pilot-এ লগইন করুন" subtitle="আপনার Facebook পেজের অটোপাইলট এক জায়গায়।">
      <LoginForm initialEmail={email} registered={registered} passwordReset={reset} accountDeleted={deleted} next={next} />
    </AuthShell>
  );
}
