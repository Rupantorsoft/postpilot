"use client";

/* eslint-disable @next/next/no-img-element -- previews are blob: / signed URLs */
import { startTransition, useActionState, useMemo, useState } from "react";
import { savePostAction, type ComposerState } from "./actions";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, MEDIA_BUCKET } from "@/lib/media";
import { CAPTION_MAX, COMMENT_MAX } from "@/lib/posts";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { dhakaLocalToDate, formatBst, toBengaliDigits } from "@/lib/time";

type Initial = {
  id: string;
  caption: string;
  firstComment: string;
  socialAccountId: string;
  scheduledLocal: string;
  mediaPath: string;
  mediaMime: string;
  previewUrl: string | null;
  lastError: string | null;
};

export function Composer({
  workspaceId,
  pages,
  initial,
  defaultWhen,
  minLocal,
}: {
  workspaceId: string;
  pages: Array<{ id: string; name: string; active: boolean }>;
  initial: Initial | null;
  defaultWhen: string;
  minLocal: string;
}) {
  const [state, action, pending] = useActionState<ComposerState, FormData>(savePostAction, null);
  const [caption, setCaption] = useState(initial?.caption ?? "");
  const [withComment, setWithComment] = useState(Boolean(initial?.firstComment));
  const [comment, setComment] = useState(initial?.firstComment ?? "");
  const [media, setMedia] = useState({ path: initial?.mediaPath ?? "", mime: initial?.mediaMime ?? "", preview: initial?.previewUrl ?? null });
  const [upload, setUpload] = useState<{ status: "idle" | "uploading" | "error"; message?: string }>({ status: "idle" });
  const [publishNow, setPublishNow] = useState(false);
  const [when, setWhen] = useState(initial?.scheduledLocal || defaultWhen);

  const whenPreview = useMemo(() => {
    const d = when ? dhakaLocalToDate(when) : null;
    return d ? formatBst(d) : null;
  }, [when]);

  const err = state?.fieldErrors ?? {};

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
      setUpload({ status: "error", message: "শুধু JPG, PNG, WEBP বা GIF ছবি দেওয়া যাবে।" });
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setUpload({ status: "error", message: "ছবির সাইজ সর্বোচ্চ ১০ MB হতে পারে।" });
      return;
    }
    setUpload({ status: "uploading" });
    const ext = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    const path = `${workspaceId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await getBrowserSupabase().storage.from(MEDIA_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) {
      setUpload({ status: "error", message: "ছবি আপলোড করা যায়নি। আবার চেষ্টা করুন।" });
      return;
    }
    setMedia({ path, mime: file.type, preview: URL.createObjectURL(file) });
    setUpload({ status: "idle" });
  }

  // Submitted by hand because React resets a form after its `action` runs: after a validation error the
  // page select and checkboxes would jump back to their first values while the screen state stayed.
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => action(data));
  }

  const captionCount = toBengaliDigits(caption.length);

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="mediaPath" value={media.path} />
      <input type="hidden" name="mediaMime" value={media.mime} />

      <div aria-live="polite" className="space-y-3 empty:hidden">
        {state?.message && (
          <p className="notice-error" role="alert">
            {state.message}
          </p>
        )}
        {initial?.lastError && !state && (
          <p className="notice-error">
            আগের চেষ্টা ব্যর্থ হয়েছে: {initial.lastError}
          </p>
        )}
      </div>

      <div className="card space-y-5">
        <div>
          <label htmlFor="socialAccountId" className="form-label">
            কোন পেজে পোস্ট হবে
          </label>
          <select id="socialAccountId" name="socialAccountId" className="form-field" defaultValue={initial?.socialAccountId || pages[0]?.id || ""} aria-invalid={Boolean(err.socialAccountId)} aria-describedby={err.socialAccountId ? "page-error" : undefined}>
            {pages.length === 0 && <option value="">কোনো পেজ কানেক্ট করা নেই</option>}
            {pages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.active ? p.name : `${p.name} (আবার কানেক্ট করতে হবে)`}
              </option>
            ))}
          </select>
          {err.socialAccountId && (
            <p id="page-error" className="mt-1.5 text-sm text-danger">
              {err.socialAccountId}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="caption" className="form-label">
            ক্যাপশন
          </label>
          <textarea
            id="caption"
            name="caption"
            rows={7}
            lang="bn"
            dir="auto"
            maxLength={CAPTION_MAX}
            className="form-field resize-y leading-relaxed"
            placeholder="আজকের অফার, নতুন কালেকশন বা যা বলতে চান লিখুন… (বাংলা, Banglish বা English)"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            aria-invalid={Boolean(err.caption)}
            aria-describedby="caption-count"
          />
          <div className="mt-1.5 flex justify-between text-xs">
            <span className="text-danger">{err.caption}</span>
            <span id="caption-count" className="text-fg-4" aria-live="polite">
              {captionCount} / {toBengaliDigits(CAPTION_MAX)} অক্ষর
            </span>
          </div>
        </div>

        <div>
          <span className="form-label">ছবি (ঐচ্ছিক)</span>
          {media.path ? (
            <div className="flex items-start gap-4">
              {media.preview ? (
                <img src={media.preview} alt="নির্বাচিত ছবির প্রিভিউ" className="h-28 w-28 rounded-xl border border-fg/10 object-cover" />
              ) : (
                <div className="flex h-28 w-28 items-center justify-center rounded-xl border border-fg/10 text-xs text-fg-4">ছবি যুক্ত</div>
              )}
              <button type="button" className="btn-ghost btn-sm" onClick={() => setMedia({ path: "", mime: "", preview: null })}>
                ছবি সরান
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-fg/15 bg-fg/[0.02] px-4 py-6 text-center text-sm text-fg-3 transition focus-within:border-brand-400 hover:border-brand-400/60">
              <span className="font-semibold text-accent">{upload.status === "uploading" ? "আপলোড হচ্ছে…" : "ছবি বেছে নিন"}</span>
              <span className="text-xs text-fg-4">JPG, PNG, WEBP বা GIF — সর্বোচ্চ ১০ MB</span>
              <input type="file" accept={ALLOWED_IMAGE_TYPES.join(",")} className="sr-only" onChange={onFile} disabled={upload.status === "uploading"} />
            </label>
          )}
          <p className="mt-1.5 text-sm text-danger" aria-live="polite">
            {upload.status === "error" ? upload.message : null}
          </p>
        </div>

        <div>
          <label className="flex items-center gap-3 text-sm text-fg-2">
            <input type="checkbox" checked={withComment} onChange={(e) => setWithComment(e.target.checked)} className="h-4 w-4 accent-[#22cdf0]" />
            পোস্টের পর নিজে থেকে প্রথম কমেন্ট দিন (যেমন অর্ডার লিংক বা দাম)
          </label>
          {withComment && (
            <div className="mt-3">
              <label htmlFor="firstComment" className="sr-only">
                প্রথম কমেন্ট
              </label>
              <textarea
                id="firstComment"
                name="firstComment"
                rows={3}
                dir="auto"
                maxLength={COMMENT_MAX}
                className="form-field"
                placeholder="অর্ডার করতে ইনবক্স করুন অথবা এই লিংকে যান…"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              {err.firstComment && <p className="mt-1.5 text-sm text-danger">{err.firstComment}</p>}
            </div>
          )}
        </div>
      </div>

      <div className="card space-y-4">
        <h2 className="card-title">কখন পোস্ট হবে</h2>
        <label className="flex items-center gap-3 text-sm text-fg-2">
          <input type="checkbox" name="publishNow" checked={publishNow} onChange={(e) => setPublishNow(e.target.checked)} className="h-4 w-4 accent-[#22cdf0]" />
          এখনই পাবলিশ করুন (১ মিনিটের মধ্যে)
        </label>
        {!publishNow && (
          <div>
            <label htmlFor="scheduledLocal" className="form-label">
              তারিখ ও সময় <span className="font-display text-accent">(BST)</span>
            </label>
            <input
              id="scheduledLocal"
              name="scheduledLocal"
              type="datetime-local"
              className="form-field [color-scheme:dark]"
              min={minLocal}
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              aria-invalid={Boolean(err.scheduledLocal)}
              aria-describedby="when-hint"
            />
            <p id="when-hint" className="form-hint">
              {err.scheduledLocal ? <span className="text-danger">{err.scheduledLocal}</span> : whenPreview ? `পোস্ট হবে: ${whenPreview}` : "সময়টি বাংলাদেশ সময় (BST, UTC+৬) হিসেবে ধরা হবে।"}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="submit" name="intent" value="draft" className="btn-ghost" disabled={pending || upload.status === "uploading"}>
          ড্রাফট সেভ করুন
        </button>
        <button type="submit" name="intent" value="schedule" className="btn-primary" disabled={pending || upload.status === "uploading" || !pages.some((p) => p.active)}>
          {pending ? "সেভ হচ্ছে…" : publishNow ? "এখনই পাবলিশ করুন" : "শিডিউল করুন"}
        </button>
      </div>
    </form>
  );
}
