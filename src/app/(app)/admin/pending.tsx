"use client";

import Form from "next/form";
import { useLinkStatus } from "next/link";
import { useFormStatus } from "react-dom";

/**
 * Feedback for clicks that stay on the same page (filters, pager, search):
 * Next.js shows no loading screen for those, so without this they look ignored.
 */
function Spinner() {
  return <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />;
}

/** Goes inside a <Link>. Swaps `children` for a spinner until the next page is ready. */
export function LinkPending({ children }: { children?: React.ReactNode }) {
  const { pending } = useLinkStatus();
  if (!pending) return children;
  return (
    <>
      <Spinner />
      <span className="sr-only" role="status">
        লোড হচ্ছে…
      </span>
    </>
  );
}

/** Search without a full page reload. */
export function SearchForm({ children }: { children: React.ReactNode }) {
  return (
    <Form action="/admin" scroll={false} className="flex gap-2">
      {children}
      <SearchButton />
    </Form>
  );
}

function SearchButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-ghost btn-sm min-w-20 shrink-0" disabled={pending} aria-busy={pending}>
      {pending && <Spinner />}
      {pending ? <span className="sr-only">খোঁজা হচ্ছে…</span> : "খুঁজুন"}
    </button>
  );
}
