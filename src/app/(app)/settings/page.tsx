import type { Metadata } from "next";
import Link from "next/link";
import { DeleteAccountForm, ProfileForm } from "./forms";
import { PageHeader } from "@/components/page-header";
import { listPages } from "@/lib/data/pages";
import { requireUser, requireWorkspace } from "@/lib/data/session";

export const metadata: Metadata = { title: "সেটিংস" };

export default async function SettingsPage() {
  const [user, workspace] = await Promise.all([requireUser(), requireWorkspace()]);
  const pages = await listPages(workspace.id);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageHeader title="সেটিংস" />

      <section className="card" aria-labelledby="profile-h">
        <h2 id="profile-h" className="card-title">
          প্রোফাইল
        </h2>
        <ProfileForm fullName={user.fullName} timezone={user.timezone} email={user.email} />
      </section>

      <section className="card" aria-labelledby="pages-h">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="pages-h" className="card-title mb-0">
            কানেক্টেড পেজ
          </h2>
          <Link href="/pages" className="text-sm text-brand-300 hover:text-brand-200">
            পেজ ম্যানেজ করুন →
          </Link>
        </div>
        {pages.length === 0 ? (
          <p className="text-slate-400">কোনো পেজ কানেক্ট করা নেই।</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {pages.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-3">
                <span className="text-white">{p.page_name}</span>
                {p.token_status === "active" ? (
                  <span className="text-sm text-emerald-300">সক্রিয়</span>
                ) : (
                  <a href="/api/meta/connect" className="text-sm font-semibold text-rose-300 underline">
                    আবার কানেক্ট করুন
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card border-rose-400/20" aria-labelledby="account-h">
        <h2 id="account-h" className="card-title">
          অ্যাকাউন্ট
        </h2>
        <p className="mb-4 text-sm text-slate-400">
          অ্যাকাউন্ট মুছে ফেললে আপনার প্রোফাইল, ওয়ার্কস্পেস, কানেক্ট করা Facebook পেজের টোকেন, সব পোস্ট ও ছবি স্থায়ীভাবে মুছে যাবে। এটি আর ফেরানো যাবে না। Facebook-এ আগে
          পাবলিশ হওয়া পোস্ট পেজে থেকে যাবে।
        </p>
        <DeleteAccountForm email={user.email} />
      </section>
    </div>
  );
}
