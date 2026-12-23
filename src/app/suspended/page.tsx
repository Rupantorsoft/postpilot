import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { withBase } from "@/lib/base-path";

export const metadata: Metadata = { title: "অ্যাকাউন্ট স্থগিত" };

/** Where requireNotSuspended() sends a suspended account. The shared login itself still works. */
export default function SuspendedPage() {
  return (
    <AuthShell title="আপনার Post Pilot স্থগিত আছে">
      <div className="space-y-5 text-center">
        <p className="text-fg-3">
          এই মুহূর্তে এই অ্যাকাউন্ট দিয়ে Post Pilot ব্যবহার করা যাচ্ছে না। Rupantorsoft-এর অন্য সফটওয়্যার আগের মতোই চলবে। জানতে বা আবার চালু করতে{" "}
          <a href="mailto:hello@rupantorsoft.com" className="text-accent underline">
            hello@rupantorsoft.com
          </a>
          -এ লিখুন।
        </p>
        <form action={withBase("/auth/signout")} method="post">
          <button type="submit" className="btn-ghost w-full py-3">
            লগআউট
          </button>
        </form>
      </div>
    </AuthShell>
  );
}
