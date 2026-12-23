import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = { title: "Post Pilot-এর তথ্য মুছে ফেলা হয়েছে" };

/** Shown after deletion. ?login=kept: another product still uses the login. */
export default async function AccountDeletedPage({ searchParams }: { searchParams: Promise<{ login?: string | string[] }> }) {
  const kept = (await searchParams).login === "kept";
  const mail = (address: string) => (
    <a href={`mailto:${address}`} className="text-accent underline">
      {address}
    </a>
  );
  return (
    <AuthShell title={kept ? "Post Pilot-এর তথ্য মুছে ফেলা হয়েছে" : "অ্যাকাউন্ট মুছে ফেলা হয়েছে"}>
      <div className="space-y-5 text-center">
        <p className="text-fg-3">
          আপনার Post Pilot প্রোফাইল, ওয়ার্কস্পেস, পেজের টোকেন, পোস্ট ও ছবি মুছে গেছে।{" "}
          {kept ? (
            <>
              একই লগইনে Rupantorsoft-এর অন্য সফটওয়্যার ব্যবহার করেন বলে লগইনটি রাখা হয়েছে। সেটিও মুছতে চাইলে {mail("privacy@rupantorsoft.com")}-এ লিখুন।
            </>
          ) : (
            "আপনার লগইনটিও মুছে গেছে।"
          )}
        </p>
        <a href={kept ? "https://rupantorsoft.com/app" : "https://rupantorsoft.com/"} className="btn-primary w-full py-3">
          {kept ? "কনসোলে যান" : "Rupantorsoft-এ ফিরে যান"}
        </a>
      </div>
    </AuthShell>
  );
}
