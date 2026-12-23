import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { SIGN_OUT_PATH } from "@/lib/supabase/session-cookie";

export const metadata: Metadata = { title: "Post Pilot বন্ধ আছে" };

/**
 * Where requireOpen() sends a suspended account, and with ?reason=off someone whose organization has Post Pilot
 * turned off. The shared login itself still works.
 */
export default async function SuspendedPage({ searchParams }: { searchParams: Promise<{ reason?: string | string[] }> }) {
  const off = (await searchParams).reason === "off";
  return (
    <AuthShell title={off ? "আপনার প্রতিষ্ঠানের জন্য Post Pilot বন্ধ আছে" : "আপনার Post Pilot স্থগিত আছে"}>
      <div className="space-y-5 text-center">
        <p className="text-fg-3">
          এই মুহূর্তে এই অ্যাকাউন্ট দিয়ে Post Pilot ব্যবহার করা যাচ্ছে না।{off && " আপনার পেজ ও পোস্ট মুছে যায়নি।"} Rupantorsoft-এর অন্য সফটওয়্যার আগের মতোই চলবে। জানতে বা আবার চালু করতে{" "}
          <a href="mailto:hello@rupantorsoft.com" className="text-accent underline">
            hello@rupantorsoft.com
          </a>
          -এ লিখুন।
        </p>
        <form action={SIGN_OUT_PATH} method="post">
          <button type="submit" className="btn-ghost w-full py-3">
            লগআউট
          </button>
        </form>
      </div>
    </AuthShell>
  );
}
