/* eslint-disable @next/next/no-img-element -- Facebook CDN URLs are short-lived; skip the image optimizer. */
export function PageAvatar({ name, url, size = 40 }: { name: string; url: string | null; size?: number }) {
  if (url) return <img src={url} alt="" width={size} height={size} className="rounded-full border border-white/10" style={{ width: size, height: size }} />;
  return (
    <span
      className="flex items-center justify-center rounded-full bg-brand-400/15 font-display font-bold text-brand-200"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
