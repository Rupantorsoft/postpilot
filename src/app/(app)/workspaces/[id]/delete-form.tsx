"use client";

import { useActionState, useState } from "react";
import { deleteWorkspaceAction, type DeleteWorkspaceState } from "../actions";
import { Icon } from "@/components/icons";

/** Danger zone on a workspace page. Opens in place; the name must be typed to enable the button. */
export function DeleteWorkspace({ id, name, onlyOne }: { id: string; name: string; onlyOne: boolean }) {
  const [state, action, pending] = useActionState<DeleteWorkspaceState, FormData>(deleteWorkspaceAction, null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const matches = typed.trim() === name;

  return (
    <section className="panel mt-8 border-rose-400/20 p-5 sm:p-6" aria-labelledby="danger-h">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <h2 id="danger-h" className="card-title mb-1">
            ওয়ার্কস্পেস মুছুন
          </h2>
          <p className="text-sm text-fg-3">
            এই ওয়ার্কস্পেসের কানেক্টেড পেজ, সব পোস্ট (শিডিউল করা সহ), ছবি ও ইতিহাস স্থায়ীভাবে মুছে যাবে। Facebook-এ আগে পাবলিশ হওয়া পোস্ট পেজে থেকে যাবে।
          </p>
          {onlyOne && <p className="mt-2 text-sm text-fg-4">এটি আপনার একমাত্র ওয়ার্কস্পেস — মুছতে হলে আগে আরেকটি তৈরি করুন।</p>}
        </div>
        {!open && (
          <button type="button" className="btn-danger btn-sm rounded-xl" disabled={onlyOne} onClick={() => setOpen(true)}>
            <Icon name="trash" className="h-4 w-4" /> মুছুন
          </button>
        )}
      </div>

      {open && (
        <form action={action} className="mt-5 space-y-4 border-t border-fg/[0.06] pt-5">
          <input type="hidden" name="id" value={id} />
          <div>
            <label htmlFor="confirmName" className="form-label">
              নিশ্চিত করতে ওয়ার্কস্পেসের নাম লিখুন: <span className="font-display text-fg">{name}</span>
            </label>
            <input
              id="confirmName"
              name="confirmName"
              autoComplete="off"
              autoFocus
              className="form-field"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
          <div aria-live="polite" className="empty:hidden">
            {state && (
              <p className="notice-error" role="alert">
                {state.message}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-danger btn-sm rounded-xl" disabled={!matches || pending}>
              {pending ? "মুছে ফেলা হচ্ছে…" : "স্থায়ীভাবে মুছে ফেলুন"}
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm rounded-xl"
              onClick={() => {
                setOpen(false);
                setTyped("");
              }}
            >
              বাতিল
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
