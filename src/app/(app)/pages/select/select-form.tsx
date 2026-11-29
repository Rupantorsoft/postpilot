"use client";

import { useActionState } from "react";
import { savePagesAction, type ActionState } from "../actions";
import { PageAvatar } from "@/components/page-avatar";

type Page = { id: string; name: string; canPublish: boolean; pictureUrl: string | null };

export function PageSelectForm({ pages }: { pages: Page[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(savePagesAction, null);

  return (
    <form action={action} className="space-y-4">
      <div aria-live="polite" className="empty:hidden">
        {state && !state.ok && (
          <p className="notice-error" role="alert">
            {state.message}
          </p>
        )}
      </div>
      <fieldset className="space-y-3">
        <legend className="sr-only">পেজ বেছে নিন</legend>
        {pages.map((p) => (
          <label
            key={p.id}
            className={`card flex cursor-pointer items-center gap-4 p-4 has-[:checked]:border-brand-400/60 ${p.canPublish ? "" : "cursor-not-allowed opacity-60"}`}
          >
            <input type="checkbox" name="pageId" value={p.id} defaultChecked={p.canPublish && pages.length === 1} disabled={!p.canPublish} className="h-5 w-5 accent-[#22cdf0]" />
            <PageAvatar name={p.name} url={p.pictureUrl} />
            <span className="flex-1">
              <span className="block font-semibold text-white">{p.name}</span>
              {!p.canPublish && <span className="text-xs text-rose-300">এই পেজে পোস্ট করার অনুমতি আপনার নেই</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <button type="submit" className="btn-primary w-full py-3" disabled={pending}>
        {pending ? "সেভ হচ্ছে…" : "বেছে নেওয়া পেজ কানেক্ট করুন"}
      </button>
    </form>
  );
}
