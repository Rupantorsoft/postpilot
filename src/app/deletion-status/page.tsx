import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { formatBst } from "@/lib/time";

export const metadata: Metadata = { title: "ডেটা মুছে ফেলার অবস্থা / Data deletion status" };

const COPY = {
  completed: {
    bn: "আপনার Facebook সংযোগ ও এর সাথে যুক্ত সব তথ্য (পেজ টোকেন, পোস্ট ও ছবি) Post Pilot থেকে মুছে ফেলা হয়েছে।",
    en: "Your Facebook connection and all related data (Page tokens, posts and images) have been deleted from Post Pilot.",
  },
  pending: {
    bn: "আপনার অনুরোধটি প্রক্রিয়াধীন আছে। কিছুক্ষণ পর আবার দেখুন।",
    en: "Your request is being processed. Please check back shortly.",
  },
  failed: {
    bn: "অনুরোধটি সম্পূর্ণ করা যায়নি। আমরা বিষয়টি দেখছি; প্রয়োজনে hello@rupantorsoft.com-এ যোগাযোগ করুন।",
    en: "We could not complete the request. We are looking into it; contact hello@rupantorsoft.com if needed.",
  },
  missing: {
    bn: "এই কনফার্মেশন কোডটি খুঁজে পাওয়া যায়নি।",
    en: "We could not find this confirmation code.",
  },
} as const;

export default async function DeletionStatusPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const clean = typeof code === "string" && /^[A-F0-9]{6,32}$/.test(code) ? code : null;

  let row: { status: "pending" | "completed" | "failed"; created_at: string; completed_at: string | null } | null = null;
  if (clean) {
    const { data } = await getAdminSupabase()
      .from("data_deletion_requests")
      .select("status, created_at, completed_at")
      .eq("confirmation_code", clean)
      .maybeSingle();
    row = data;
  }
  const copy = row ? COPY[row.status] : COPY.missing;
  const tone = row?.status === "completed" ? "notice-success" : row?.status === "pending" ? "notice-info" : "notice-error";

  return (
    <div className="container-page min-h-dvh py-8">
      <Logo href="https://rupantorsoft.com" />
      <main className="mx-auto mt-12 max-w-xl">
        <div className="card space-y-5">
          <h1 className="text-2xl font-bold text-white">
            ডেটা মুছে ফেলার অবস্থা <span className="block font-display text-base font-medium text-slate-400">Data deletion status</span>
          </h1>
          {clean && (
            <p className="text-sm text-slate-400">
              কনফার্মেশন কোড / Confirmation code: <span className="font-display font-semibold text-white">{clean}</span>
            </p>
          )}
          <div className={tone} role="status">
            <p>{copy.bn}</p>
            <p className="mt-2 opacity-80" lang="en">
              {copy.en}
            </p>
          </div>
          {row && (
            <p className="text-sm text-slate-400">
              অনুরোধের সময় / Requested: {formatBst(row.created_at)}
              {row.completed_at && (
                <>
                  <br />
                  সম্পন্ন / Completed: {formatBst(row.completed_at)}
                </>
              )}
            </p>
          )}
          <p className="text-sm text-slate-500">
            বিস্তারিত / Details:{" "}
            <a className="text-brand-300 hover:text-brand-200" href="https://rupantorsoft.com/data-deletion">
              rupantorsoft.com/data-deletion
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}
