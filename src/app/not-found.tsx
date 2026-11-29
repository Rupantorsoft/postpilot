import Link from "next/link";

export default function NotFound() {
  return (
    <main className="container-page flex min-h-dvh flex-col items-center justify-center text-center">
      <p className="font-display text-6xl font-bold text-brand-400">৪০৪</p>
      <h1 className="mt-4 text-2xl font-bold text-white">পেজটি খুঁজে পাওয়া যায়নি</h1>
      <Link href="/dashboard" className="btn-primary mt-6">
        ড্যাশবোর্ডে ফিরে যান
      </Link>
    </main>
  );
}
