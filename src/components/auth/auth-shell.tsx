import { Logo } from "@/components/logo";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden">
      <div className="bg-grid pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
      <div className="bg-glow pointer-events-none absolute -top-40 left-1/2 -z-10 h-96 w-96 -translate-x-1/2" aria-hidden="true" />
      <header className="container-page py-6">
        <Logo href="/login" />
      </header>
      <main className="container-page flex flex-1 items-start justify-center pb-16 pt-6 sm:items-center">
        <div className="w-full max-w-md">
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-bold text-fg sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-2 text-fg-3">{subtitle}</p>}
          </div>
          <div className="card">{children}</div>
        </div>
      </main>
    </div>
  );
}

export function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#1877F2" d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.32l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07" />
    </svg>
  );
}
