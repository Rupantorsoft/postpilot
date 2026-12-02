"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/icons";
import { UserAvatar } from "@/components/user-avatar";
import { AVATAR_SIZE } from "@/lib/avatar";
import { TIMEZONES } from "@/lib/timezones";
import { deleteAccountAction, removeAvatarAction, updateProfileAction, uploadAvatarAction, type AvatarState, type SettingsState } from "./actions";

/** Center-crops to a square and shrinks to AVATAR_SIZE. WebP where the browser can encode it, else JPEG. */
async function toSquare(file: File): Promise<Blob> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    const encode = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.86));
    const webp = await encode("image/webp");
    if (webp?.type === "image/webp") return webp;
    const jpeg = await encode("image/jpeg");
    if (!jpeg) throw new Error("encode");
    return jpeg;
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function AvatarForm({ url, initials, name }: { url: string | null; initials: string; name: string }) {
  const [current, setCurrent] = useState(url);
  const [preview, setPreview] = useState<string | null>(null);
  const [state, setState] = useState<AvatarState>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const onPick = async (file: File | undefined) => {
    if (!file) return;
    setState(null);
    let blob: Blob;
    try {
      blob = await toSquare(file);
    } catch {
      setState({ ok: false, message: "ছবিটি খোলা যায়নি। JPG, PNG বা WebP ছবি দিন।" });
      return;
    }
    const local = URL.createObjectURL(blob);
    setPreview(local);
    const fd = new FormData();
    fd.set("photo", new File([blob], `avatar.${blob.type === "image/webp" ? "webp" : "jpg"}`, { type: blob.type }));
    start(async () => {
      const res = await uploadAvatarAction(fd);
      setState(res);
      if (res?.ok) setCurrent(res.url ?? null);
      setPreview(null);
      URL.revokeObjectURL(local);
    });
  };

  const onRemove = () =>
    start(async () => {
      const res = await removeAvatarAction();
      setState(res);
      if (res?.ok) setCurrent(null);
    });

  return (
    <div className="flex flex-wrap items-center gap-5">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending}
        className="group relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-4"
        aria-label="প্রোফাইল ছবি বদলান"
      >
        <UserAvatar url={preview ?? current} initials={initials} className="h-20 w-20 text-xl" />
        <span
          className={`absolute inset-0 flex items-center justify-center rounded-full bg-ink-950/55 text-white transition ${pending ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}
          aria-hidden="true"
        >
          {pending ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Icon name="camera" className="h-6 w-6" />}
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-fg">{name}</p>
        <p className="mt-0.5 text-sm text-fg-4">JPG, PNG বা WebP। বর্গাকারে কেটে ছোট করে নেওয়া হবে।</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn-ghost btn-sm rounded-xl" disabled={pending} onClick={() => input.current?.click()}>
            <Icon name="camera" className="h-4 w-4" /> {current ? "ছবি বদলান" : "ছবি আপলোড করুন"}
          </button>
          {current && (
            <button type="button" className="btn-sm rounded-xl px-3.5 py-1.5 text-sm font-medium text-fg-3 hover:text-danger" disabled={pending} onClick={onRemove}>
              সরান
            </button>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          void onPick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div aria-live="polite" className="w-full empty:hidden">
        {state && <p className={state.ok ? "notice-success" : "notice-error"}>{state.message}</p>}
      </div>
    </div>
  );
}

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
          নিশ্চিত করতে আপনার ইমেইল লিখুন: <span className="font-display text-fg">{email}</span>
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
