/** Stable colour per workspace so the same project always looks the same. Literal classes for Tailwind. */
const TONES = [
  "from-brand-400 to-brand-600 text-ink-950",
  "from-iris-400 to-iris-500 text-white",
  "from-emerald-300 to-emerald-500 text-ink-950",
  "from-amber-300 to-amber-500 text-ink-950",
  "from-rose-300 to-rose-500 text-ink-950",
  "from-sky-300 to-indigo-500 text-white",
] as const;

export function workspaceTone(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

export function workspaceInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const text = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] ?? "?").slice(0, 2);
  return text.toUpperCase();
}
