import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";

export function AuthErrorCard({ message }: { message: string }) {
  return (
    <AuthShell title="লগইন করা যায়নি">
      <div className="space-y-5 text-center">
        <p className="notice-error" role="alert">
          {message}
        </p>
        <Link href="/login" className="btn-primary w-full py-3">
          লগইন পেজে ফিরে যান
        </Link>
      </div>
    </AuthShell>
  );
}
