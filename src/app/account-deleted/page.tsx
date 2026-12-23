import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = { title: "Post Pilot-এর তথ্য মুছে ফেলা হয়েছে" };

/** Shown after deletion when the login was kept because another product uses it. */
export default function AccountDeletedPage() {
  return (
    <AuthShell title="Post Pilot-এর তথ্য মুছে ফেলা হয়েছে">
      <div className="space-y-5 text-center">
        <p className="text-fg-3">
          আপনার Post Pilot প্রোফাইল, ওয়ার্কস্পেস, পেজের টোকেন, পোস্ট ও ছবি মুছে গেছে। একই লগইনে Rupantorsoft-এর অন্য সফটওয়্যার ব্যবহার করেন বলে লগইনটি রাখা হয়েছে। সেটিও
          মুছতে চাইলে{" "}
          <a href="mailto:privacy@rupantorsoft.com" className="text-accent underline">
            privacy@rupantorsoft.com
          </a>
          -এ লিখুন।
        </p>
        <a href="https://rupantorsoft.com/dashboard/" className="btn-primary w-full py-3">
          ড্যাশবোর্ডে যান
        </a>
      </div>
    </AuthShell>
  );
}
