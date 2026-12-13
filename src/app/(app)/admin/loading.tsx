const bar = "animate-pulse rounded-lg bg-fg/[0.06]";

/** Shown the moment an admin page is opened, including list → account and back. */
export default function AdminLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">লোড হচ্ছে…</span>
      <div className={`mb-8 h-10 w-56 ${bar}`} />
      <div className="mb-8 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="panel space-y-3 p-5">
            <div className={`h-8 w-24 ${bar}`} />
            <div className={`h-8 w-16 ${bar}`} />
          </div>
        ))}
      </div>
      <div className="panel divide-y divide-fg/[0.06]">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-3 px-5 py-4">
            <div className={`h-10 w-10 shrink-0 ${bar} rounded-full`} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className={`h-4 w-40 max-w-full ${bar}`} />
              <div className={`h-3 w-56 max-w-full ${bar}`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
