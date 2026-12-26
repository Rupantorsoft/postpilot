import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { TokenBar, formatReset, formatTokens } from "@/components/token-meter";
import { DEFAULT_MONTHLY_TOKENS, getTokenBudget } from "@/lib/ai";
import { withBase } from "@/lib/base-path";
import { PLAN_NAMES, type Payment, type Plan } from "@/lib/billing/plans";
import { listPayments, listPlans, paymentGateway } from "@/lib/billing/server";
import { requireUser } from "@/lib/data/session";

export const metadata: Metadata = { title: "প্ল্যান ও পেমেন্ট" };

const RESULTS: Record<string, { tone: "success" | "error" | "info"; text: string }> = {
  paid: { tone: "success", text: "পেমেন্ট পাওয়া গেছে। আপনার প্ল্যান চালু।" },
  canceled: { tone: "info", text: "পেমেন্ট বাতিল করা হয়েছে।" },
  pending: { tone: "info", text: "পেমেন্ট এখনো নিশ্চিত হয়নি। টাকা কাটা হয়ে থাকলে একটু পরে নিচের তালিকায় “আবার দেখুন” চাপুন।" },
  review: { tone: "error", text: "একটি পেমেন্ট পেয়েছি, কিন্তু টাকার পরিমাণ মেলেনি। ট্রানজ্যাকশন আইডিসহ Rupantorsoft-এর সাথে যোগাযোগ করুন।" },
  busy: { tone: "error", text: "অনেকগুলো পেমেন্ট অসম্পূর্ণ আছে। এক ঘণ্টা পর আবার চেষ্টা করুন।" },
  closed: { tone: "info", text: "পেইড প্ল্যান এখনো চালু হয়নি।" },
  error: { tone: "error", text: "পেমেন্ট পেজ খোলা যায়নি। কয়েক মিনিট পর আবার চেষ্টা করুন।" },
};
const NOTICE = { success: "notice-success", error: "notice-error", info: "notice-info" };
const STATUS = { pending: "অপেক্ষমাণ", paid: "পরিশোধিত", review: "যাচাই দরকার" };

const taka = (n: number) => `৳${formatTokens(Number(n))}`;

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const user = await requireUser();
  const [{ result }, budget] = await Promise.all([searchParams, getTokenBudget(user.id)]);
  let open = paymentGateway() !== null;
  let plans: Plan[] = [];
  let payments: Payment[] = [];
  try {
    [plans, payments] = await Promise.all([listPlans(), listPayments(user.id)]);
  } catch (err) {
    console.error("plan page: billing tables unavailable", err);
    open = false;
  }
  const notice = result && Object.hasOwn(RESULTS, result) ? RESULTS[result] : null;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageHeader title="প্ল্যান ও পেমেন্ট" description="AI স্টুডিওতে বেশি লিখতে চাইলে প্ল্যান নিন। পোস্ট শিডিউল আর পাবলিশ করা ফ্রি-ই থাকছে।" />

      {notice && (
        <p role="status" data-result={result} className={NOTICE[notice.tone]}>
          {notice.text}
        </p>
      )}

      <section className="card" aria-labelledby="current-h">
        <h2 id="current-h" className="card-title">
          বর্তমান প্ল্যান: <span data-testid="current-plan">{budget.plan ? (PLAN_NAMES[budget.plan] ?? budget.plan) : "ফ্রি"}</span>
        </h2>
        {budget.available ? (
          <>
            <p className="mb-3 text-sm text-fg-3">
              {formatTokens(budget.remaining)} টোকেন বাকি, মোট {formatTokens(budget.limit)}।{" "}
              {budget.plan ? `মেয়াদ শেষ ${formatReset(budget.resetsAt)}।` : `${formatReset(budget.resetsAt)} আবার নতুন করে পাবেন।`}
            </p>
            <TokenBar used={budget.used} limit={budget.limit} />
          </>
        ) : (
          <p className="text-sm text-fg-4">টোকেনের হিসাব এখন আনা যাচ্ছে না।</p>
        )}
      </section>

      {open ? (
        <section aria-labelledby="plans-h">
          <h2 id="plans-h" className="card-title">
            প্ল্যান বেছে নিন
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {plans.map((p) => (
              <form key={p.id} method="post" action={withBase("/api/billing/checkout")} className="card flex flex-col gap-3">
                <input type="hidden" name="plan" value={p.id} />
                <h3 className="text-lg font-semibold text-fg">{PLAN_NAMES[p.id] ?? p.id}</h3>
                <p className="text-fg-3">
                  <span className="font-display text-3xl font-bold text-fg">{taka(p.price_bdt)}</span> / মাস
                </p>
                <p className="text-sm text-fg-3">
                  মাসে {formatTokens(p.monthly_tokens)} AI টোকেন, ফ্রি প্ল্যানের {formatTokens(Math.round(p.monthly_tokens / DEFAULT_MONTHLY_TOKENS))} গুণ
                </p>
                <button type="submit" className="btn-primary mt-auto">
                  {budget.plan === p.id ? "আরও এক মাস নিন" : "এই প্ল্যান নিন"}
                </button>
              </form>
            ))}
          </div>
          <p className="mt-3 text-sm text-fg-4">
            RupantorPay দিয়ে বিকাশ, নগদ, রকেট বা উপায়ে পেমেন্ট করুন। একবার পেমেন্টে এক মাস চলবে, নিজে থেকে টাকা কাটা হবে না। বড় প্ল্যান নিলে সেটা
            সাথে সাথে শুরু হয়, একই বা ছোট প্ল্যান শুরু হয় বর্তমান মেয়াদ শেষে।
          </p>
        </section>
      ) : (
        <p className="notice-info">পেইড প্ল্যান এখনো চালু হয়নি। আপাতত Post Pilot ফ্রি।</p>
      )}

      {payments.length > 0 && (
        <section className="card" aria-labelledby="history-h">
          <h2 id="history-h" className="card-title">
            পেমেন্টের ইতিহাস
          </h2>
          <ul className="divide-y divide-fg/5">
            {payments.map((p) => (
              <li key={p.id} data-status={p.status} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm">
                <span className="text-fg">
                  {PLAN_NAMES[p.plan_id] ?? p.plan_id} · {taka(p.amount_bdt)}
                </span>
                <span className="text-fg-3">
                  {p.period_start && p.period_end ? `${formatReset(p.period_start)} থেকে ${formatReset(p.period_end)}` : formatReset(p.created_at)}
                </span>
                <span className="flex items-center gap-3 text-fg-3">
                  {STATUS[p.status]}
                  {p.status === "pending" && p.transaction_id && (
                    <form method="post" action={withBase("/api/billing/recheck")}>
                      <input type="hidden" name="payment" value={p.id} />
                      <button type="submit" className="font-semibold text-accent hover:underline">
                        আবার দেখুন
                      </button>
                    </form>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
