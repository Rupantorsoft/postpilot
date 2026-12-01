/** Shown instantly while a page in the app loads (the sidebar and top bar stay put). */
export default function Loading() {
  const bar = "animate-pulse rounded-lg bg-white/[0.06]";
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">লোড হচ্ছে…</span>
      <div className="mb-8 space-y-3">
        <div className={`h-4 w-32 ${bar}`} />
        <div className={`h-9 w-56 ${bar}`} />
        <div className={`h-4 w-72 max-w-full ${bar}`} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="panel space-y-4 p-5">
            <div className={`h-10 w-10 ${bar} rounded-xl`} />
            <div className={`h-8 w-16 ${bar}`} />
            <div className={`h-3 w-40 max-w-full ${bar}`} />
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className={`panel h-72 xl:col-span-2`} />
        <div className="panel h-72" />
      </div>
    </div>
  );
}
