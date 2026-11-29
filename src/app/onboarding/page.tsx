import type { Metadata } from "next";
import Link from "next/link";
import { DnaLearning } from "./dna-learning";
import { BetaPill } from "@/components/beta-pill";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { MetaNotices } from "@/components/meta-notices";
import { PageAvatar } from "@/components/page-avatar";
import { listPages } from "@/lib/data/pages";
import { requireUser, requireWorkspace } from "@/lib/data/session";
import { toBengaliDigits } from "@/lib/time";

export const metadata: Metadata = { title: "শুরু করুন" };

const STEPS = ["welcome", "connect", "dna", "done"] as const;
type Step = (typeof STEPS)[number];
const STEP_LABELS: Record<Step, string> = { welcome: "স্বাগতম", connect: "পেজ কানেক্ট", dna: "Brand DNA", done: "শুরু" };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const [user, workspace] = await Promise.all([requireUser(), requireWorkspace()]);
  const pages = await listPages(workspace.id);

  const requested = typeof params.step === "string" ? (params.step as Step) : undefined;
  const step: Step = requested && STEPS.includes(requested) ? requested : params.connected || params.meta_error ? "connect" : "welcome";
  const index = STEPS.indexOf(step);

  return (
    <div className="relative isolate min-h-dvh overflow-hidden">
      <div className="bg-grid pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
      <header className="container-page flex items-center justify-between py-6">
        <Logo />
        <BetaPill />
      </header>
      <main className="container-page max-w-2xl pb-16">
        <ol className="mb-8 flex items-center gap-2 text-xs" aria-label="অনবোর্ডিং ধাপ">
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-1 flex-col gap-1.5" aria-current={i === index ? "step" : undefined}>
              <span className={`h-1 rounded-full ${i <= index ? "bg-brand-400" : "bg-white/10"}`} />
              <span className={i === index ? "text-brand-200" : "text-slate-500"}>
                {toBengaliDigits(i + 1)}. {STEP_LABELS[s]}
              </span>
            </li>
          ))}
        </ol>

        <div className="card p-7 sm:p-9">
          {step === "welcome" && (
            <div className="space-y-5">
              <p className="eyebrow">Post Pilot</p>
              <h1 className="text-3xl font-bold text-white">স্বাগতম, {user.fullName}! 👋</h1>
              <p className="leading-relaxed text-slate-300">
                Post Pilot আপনার Facebook পেজের জন্য AI অটোপাইলট। পেজ কানেক্ট করুন, AI আপনার Brand DNA শিখবে, তারপর চ্যাট করেই কয়েক দিনের পোস্ট তৈরি — আপনি অনুমোদন দিলেই
                সঠিক BST সময়ে নিজে থেকে পাবলিশ।
              </p>
              <ul className="space-y-2 text-sm text-slate-400">
                <li className="flex gap-2">
                  <Icon name="check" className="h-5 w-5 text-emerald-300" /> শুধু অফিসিয়াল Meta API — কোনো পাসওয়ার্ড লাগে না
                </li>
                <li className="flex gap-2">
                  <Icon name="check" className="h-5 w-5 text-emerald-300" /> আপনার অনুমতি ছাড়া কিছুই পোস্ট হয় না
                </li>
                <li className="flex gap-2">
                  <Icon name="check" className="h-5 w-5 text-emerald-300" /> যেকোনো সময় ডিসকানেক্ট বা সব তথ্য মুছে ফেলা যায়
                </li>
              </ul>
              <Link href="/onboarding?step=connect" className="btn-primary w-full py-3 sm:w-auto">
                চলুন শুরু করি
              </Link>
            </div>
          )}

          {step === "connect" && (
            <div className="space-y-5">
              <h1 className="text-2xl font-bold text-white">আপনার Facebook পেজ কানেক্ট করুন</h1>
              <MetaNotices params={params} />
              {pages.length > 0 ? (
                <>
                  <ul className="space-y-2">
                    {pages.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 rounded-xl border border-white/10 p-3">
                        <PageAvatar name={p.page_name} url={p.page_picture_url} />
                        <span className="flex-1 font-semibold text-white">{p.page_name}</span>
                        <Icon name="check" className="h-5 w-5 text-emerald-300" />
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-3">
                    <Link href="/onboarding?step=dna" className="btn-primary">
                      পরের ধাপ
                    </Link>
                    <a href="/api/meta/connect?return=/onboarding" className="btn-ghost">
                      আরও পেজ যোগ করুন
                    </a>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-slate-300">
                    Facebook-এ লগইন করে যে পেজগুলো Post Pilot ম্যানেজ করবে সেগুলো বেছে নিন। আমরা শুধু পেজের তালিকা দেখা, এনগেজমেন্ট পড়া এবং আপনার অনুমোদিত পোস্ট
                    পাবলিশ করার অনুমতি চাই।
                  </p>
                  <a href="/api/meta/connect?return=/onboarding" className="btn-primary w-full py-3 sm:w-auto">
                    <Icon name="facebook" className="h-5 w-5" /> Facebook পেজ কানেক্ট করুন
                  </a>
                  <p>
                    <Link href="/onboarding?step=dna" className="text-sm text-slate-500 hover:text-slate-300">
                      এখন না, পরে করব
                    </Link>
                  </p>
                </>
              )}
            </div>
          )}

          {step === "dna" && <DnaLearning hasPages={pages.length > 0} />}

          {step === "done" && (
            <div className="space-y-5 text-center">
              <h1 className="text-2xl font-bold text-white">সব প্রস্তুত! 🚀</h1>
              <p className="text-slate-300">এখন আপনার প্রথম পোস্ট লিখে শিডিউল করে ফেলুন।</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link href="/compose" className="btn-primary">
                  প্রথম পোস্ট লিখুন
                </Link>
                <Link href="/dashboard" className="btn-ghost">
                  ড্যাশবোর্ডে যান
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
