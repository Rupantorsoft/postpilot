"use client";

import { useFormStatus } from "react-dom";

/** Submit button that asks for confirmation first. */
export function ConfirmButton({ message, className, children }: { message: string; className?: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {pending ? "অপেক্ষা করুন…" : children}
    </button>
  );
}

export function SubmitButton({ className, children, pendingText = "সেভ হচ্ছে…", name, value }: { className?: string; children: React.ReactNode; pendingText?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value}>
      {pending ? pendingText : children}
    </button>
  );
}
