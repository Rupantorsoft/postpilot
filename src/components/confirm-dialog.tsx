"use client";

import { useEffect, useId, useRef } from "react";
import { useFormStatus } from "react-dom";

type Props = {
  /** Classes and content of the button that opens the dialog. */
  className?: string;
  children: React.ReactNode;
  title: string;
  /** What will happen, one point per line. */
  points: string[];
  confirmLabel: string;
};

/**
 * Asks before a destructive form is submitted. Goes inside the <form>: the
 * confirm button is the form's submit button. Uses the native <dialog>, which
 * traps focus, closes on Escape and returns focus to the opening button.
 */
export function ConfirmDialog({ className, children, title, points, confirmLabel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const { pending } = useFormStatus();
  const id = useId();

  // The action redirects back to the same page, which keeps this component mounted.
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) ref.current?.close();
    wasPending.current = pending;
  }, [pending]);

  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.showModal()}>
        {children}
      </button>
      <dialog
        ref={ref}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        onCancel={(e) => pending && e.preventDefault()}
        onClick={(e) => e.target === e.currentTarget && !pending && ref.current?.close()}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-fg/10 bg-raised p-0 text-left text-fg-2 shadow-[var(--pp-shadow-pop)] backdrop:bg-ink-950/70 backdrop:backdrop-blur-sm"
      >
        <div className="p-6">
          <h2 id={`${id}-title`} className="text-lg font-semibold break-words text-fg">
            {title}
          </h2>
          <ul id={`${id}-text`} className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-fg-3">
            {points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-ghost text-sm" disabled={pending} onClick={() => ref.current?.close()}>
              বাতিল
            </button>
            <button type="submit" className="btn-danger text-sm" disabled={pending}>
              {pending ? "অপেক্ষা করুন…" : confirmLabel}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
