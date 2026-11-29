import type { PostStatus } from "@/lib/posts";

const LABELS: Record<PostStatus, string> = {
  draft: "ড্রাফট",
  approved: "অনুমোদিত",
  scheduled: "শিডিউলড",
  publishing: "পাবলিশ হচ্ছে",
  published: "পাবলিশড",
  failed: "ব্যর্থ",
  cancelled: "বাতিল",
};

const STYLES: Record<PostStatus, string> = {
  draft: "border-white/15 bg-white/5 text-slate-300",
  approved: "border-brand-400/30 bg-brand-400/10 text-brand-200",
  scheduled: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  publishing: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  published: "border-brand-400/40 bg-brand-400/15 text-brand-100",
  failed: "border-rose-400/40 bg-rose-500/10 text-rose-300",
  cancelled: "border-white/10 bg-white/[0.03] text-slate-500",
};

export function StatusBadge({ status }: { status: PostStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STYLES[status]}`} data-status={status}>
      {LABELS[status]}
    </span>
  );
}

export const STATUS_LABELS = LABELS;
