import { PageAvatar } from "@/components/page-avatar";

/** Overlapping avatars of a workspace's connected pages. */
export function PageStack({ pages, size = 22, max = 3 }: { pages: Array<{ id: string; page_name: string; page_picture_url: string | null }>; size?: number; max?: number }) {
  if (pages.length === 0) return null;
  const extra = pages.length - max;
  return (
    <span className="flex items-center -space-x-1.5">
      {pages.slice(0, max).map((p) => (
        <span key={p.id} className="rounded-full ring-2 ring-surface" title={p.page_name}>
          <PageAvatar name={p.page_name} url={p.page_picture_url} size={size} />
        </span>
      ))}
      {extra > 0 && (
        <span className="flex items-center justify-center rounded-full bg-fg/10 text-[10px] font-semibold text-fg-2 ring-2 ring-surface" style={{ width: size, height: size }}>
          +{extra}
        </span>
      )}
    </span>
  );
}
