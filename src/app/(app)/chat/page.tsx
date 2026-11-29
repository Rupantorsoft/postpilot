import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "AI চ্যাট" };

/** Phase 3 placeholder: campaign generator + chat assistant. */
export default function ChatPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="AI চ্যাট" description="শীঘ্রই আসছে।" />
      <div className="card space-y-4">
        <p className="flex items-center gap-2 font-semibold text-white">
          <Icon name="spark" className="h-5 w-5 text-brand-300" /> চ্যাট করেই পুরো মাসের পোস্ট
        </p>
        <ul className="list-disc space-y-2 pl-5 text-slate-300">
          <li>“আগামী ৭ দিনের জন্য ঈদ অফারের পোস্ট বানাও” — বললেই ক্যাম্পেইন তৈরি।</li>
          <li>বাংলা, Banglish বা English — আপনার পেজের Brand DNA অনুযায়ী।</li>
          <li>বাংলাদেশের উৎসব ও দিবসের ক্যালেন্ডার, ছবিতে বাংলা লেখা।</li>
          <li>এক ক্লিকে সব অনুমোদন, তারপর সঠিক BST সময়ে অটো-পাবলিশ।</li>
        </ul>
        <p className="text-sm text-slate-500">ততক্ষণ কম্পোজার দিয়ে নিজেই পোস্ট শিডিউল করুন।</p>
        <Link href="/compose" className="btn-primary">
          নতুন পোস্ট লিখুন
        </Link>
      </div>
    </div>
  );
}
