import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "পেজটি খুঁজে পাওয়া যায়নি" };

export default function NotFound() {
  return (
    <main className="container-page flex min-h-dvh flex-col items-center justify-center text-center">
      <p className="font-display text-6xl font-bold text-accent">৪০৪</p>
      <h1 className="mt-4 text-2xl font-bold text-fg">পেজটি খুঁজে পাওয়া যায়নি</h1>
      <Link href="/dashboard" className="btn-primary mt-6">
        ড্যাশবোর্ডে ফিরে যান
      </Link>
    </main>
  );
}
