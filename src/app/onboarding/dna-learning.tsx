"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const STAGES = ["পুরোনো পোস্টগুলো পড়া হচ্ছে…", "লেখার টোন ও ভাষা বোঝা হচ্ছে…", "সেরা পোস্টিং সময় খোঁজা হচ্ছে…"];

/** Phase 2 placeholder: Brand DNA analysis will replace this simulated progress. */
export function DnaLearning({ hasPages }: { hasPages: boolean }) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length)), 1400);
    return () => clearInterval(t);
  }, []);
  const done = stage >= STAGES.length;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">AI আপনার Brand DNA শিখছে…</h1>
      <ul className="space-y-3" aria-live="polite">
        {STAGES.map((label, i) => (
          <li key={label} className={`flex items-center gap-3 ${i <= stage ? "text-slate-200" : "text-slate-600"}`}>
            <span className={`h-2.5 w-2.5 rounded-full ${i < stage ? "bg-emerald-400" : i === stage ? "animate-pulse bg-brand-400" : "bg-white/10"}`} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
      <p className="notice-info">
        {hasPages
          ? "পুরো Brand DNA বিশ্লেষণ (টোন, ভাষার মিশ্রণ, বিষয়, সেরা সময়) খুব শীঘ্রই চালু হচ্ছে। চালু হলে আপনার পেজের জন্য নিজে থেকেই তৈরি হবে এবং আপনি এডিট করতে পারবেন।"
          : "পেজ কানেক্ট করলে AI আপনার পেজের স্টাইল শিখতে পারবে। Brand DNA ফিচারটি খুব শীঘ্রই চালু হচ্ছে।"}
      </p>
      <Link href="/onboarding?step=done" className={`btn-primary ${done ? "" : "opacity-80"}`}>
        ড্যাশবোর্ডে চলুন
      </Link>
    </div>
  );
}
