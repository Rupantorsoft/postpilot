"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="container-page flex min-h-dvh flex-col items-center justify-center text-center" role="alert">
      <h1 className="text-2xl font-bold text-white">কিছু একটা সমস্যা হয়েছে</h1>
      <p className="mt-2 text-slate-400">একটু পরে আবার চেষ্টা করুন।</p>
      <button type="button" onClick={reset} className="btn-primary mt-6">
        আবার চেষ্টা করুন
      </button>
    </main>
  );
}
