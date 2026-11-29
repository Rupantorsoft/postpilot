"use client";

import { useActionState, useState } from "react";
import { TIMEZONES } from "@/lib/timezones";
import { deleteAccountAction, updateProfileAction, type SettingsState } from "./actions";

const TZ_LABELS: Record<string, string> = {
  "Asia/Dhaka": "বাংলাদেশ (BST, UTC+৬)",
  "Asia/Kolkata": "ভারত (UTC+৫:৩০)",
  "Asia/Dubai": "সংযুক্ত আরব আমিরাত (UTC+৪)",
  "Asia/Riyadh": "সৌদি আরব (UTC+৩)",
  "Asia/Kuala_Lumpur": "মালয়েশিয়া (UTC+৮)",
  "Asia/Singapore": "সিঙ্গাপুর (UTC+৮)",
  "Europe/London": "যুক্তরাজ্য (লন্ডন)",
  "America/New_York": "যুক্তরাষ্ট্র (নিউ ইয়র্ক)",
};

export function ProfileForm({ fullName, timezone, email }: { fullName: string; timezone: string; email: string }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(updateProfileAction, null);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className="form-label">
          ইমেইল
        </label>
        <input id="email" className="form-field opacity-70" value={email} readOnly />
      </div>
      <div>
        <label htmlFor="fullName" className="form-label">
          নাম
        </label>
        <input id="fullName" name="fullName" defaultValue={fullName} required maxLength={100} className="form-field" autoComplete="name" />
      </div>
      <div>
        <label htmlFor="timezone" className="form-label">
          টাইমজোন
        </label>
        <select id="timezone" name="timezone" defaultValue={timezone} className="form-field">
          {TIMEZONES.map((tz) => (
            <option key={tz} value={tz}>
              {TZ_LABELS[tz]}
            </option>
          ))}
        </select>
        <p className="form-hint">পোস্টের সময় এখন BST (বাংলাদেশ সময়) অনুযায়ী দেখানো হয়।</p>
      </div>
      <div aria-live="polite" className="empty:hidden">
        {state && <p className={state.ok ? "notice-success" : "notice-error"}>{state.message}</p>}
      </div>
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "সেভ হচ্ছে…" : "সেভ করুন"}
      </button>
    </form>
  );
}

export function DeleteAccountForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(deleteAccountAction, null);
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === email.toLowerCase();
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="confirmEmail" className="form-label">
          নিশ্চিত করতে আপনার ইমেইল লিখুন: <span className="font-display text-white">{email}</span>
        </label>
        <input id="confirmEmail" name="confirmEmail" type="email" autoComplete="off" className="form-field" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </div>
      <div aria-live="polite" className="empty:hidden">
        {state && !state.ok && (
          <p className="notice-error" role="alert">
            {state.message}
          </p>
        )}
      </div>
      <button type="submit" className="btn-danger" disabled={!matches || pending}>
        {pending ? "মুছে ফেলা হচ্ছে…" : "অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলুন"}
      </button>
    </form>
  );
}
