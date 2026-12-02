/** "Md Rafiul Mahin" → "RM": first two words, skipping a leading Md/Mohammad. */
export function userInitials(name: string) {
  const parts = name
    .replace(/^(md|mohammad|mohammed)\.?\s+/i, "")
    .trim()
    .split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** The user's photo, or their initials on the brand gradient when there is none. Decorative: the name is always shown or announced nearby. */
export function UserAvatar({ url, initials, className = "h-9 w-9 text-xs" }: { url: string | null; initials: string; className?: string }) {
  if (url) {
    // Plain <img>: photos come from our storage or the sign-in provider, already small.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" aria-hidden="true" referrerPolicy="no-referrer" className={`${className} shrink-0 rounded-full object-cover ring-1 ring-fg/10`} />;
  }
  return (
    <span
      className={`flex ${className} shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-iris-500 font-display font-bold text-white`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
