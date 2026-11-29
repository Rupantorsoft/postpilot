import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetRequestForm } from "./reset-request-form";

export const metadata: Metadata = { title: "পাসওয়ার্ড রিসেট" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return (
    <AuthShell title="পাসওয়ার্ড রিসেট করুন" subtitle="আপনার ইমেইলে একটি রিসেট লিংক পাঠানো হবে।">
      <ResetRequestForm initialEmail={typeof email === "string" ? email : ""} />
    </AuthShell>
  );
}
