"use client";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { THEME_COOKIE, type ThemePref } from "@/lib/theme";

const OPTIONS: Array<{ value: ThemePref; label: string; icon: IconName }> = [
  { value: "light", label: "লাইট", icon: "sun" },
  { value: "dark", label: "ডার্ক", icon: "moon" },
  { value: "system", label: "সিস্টেম", icon: "monitor" },
];

/** Applies instantly on the client (no reload) and remembers the choice in a cookie so the server renders it next time. */
function applyTheme(pref: ThemePref) {
  const root = document.documentElement;
  if (pref === "system") {
    delete root.dataset.theme;
    document.cookie = `${THEME_COOKIE}=; path=/; max-age=0; samesite=lax`;
  } else {
    root.dataset.theme = pref;
    document.cookie = `${THEME_COOKIE}=${pref}; path=/; max-age=31536000; samesite=lax`;
  }
  window.dispatchEvent(new CustomEvent("pp-theme", { detail: pref }));
}

function useThemePref(initial: ThemePref) {
  const [pref, setPref] = useState(initial);
  useEffect(() => {
    const on = (e: Event) => setPref((e as CustomEvent<ThemePref>).detail);
    window.addEventListener("pp-theme", on);
    return () => window.removeEventListener("pp-theme", on);
  }, []);
  return pref;
}

/** Three-way segmented control: light / dark / system. */
export function ThemeSegment({ initial }: { initial: ThemePref }) {
  const pref = useThemePref(initial);
  return (
    <div role="radiogroup" aria-label="থিম" className="grid grid-cols-3 gap-1 rounded-xl border border-fg/[0.07] bg-fg/[0.03] p-1">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={pref === o.value}
          onClick={() => applyTheme(o.value)}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
            pref === o.value ? "bg-surface text-fg shadow-sm ring-1 ring-fg/10" : "text-fg-3 hover:text-fg"
          }`}
        >
          <Icon name={o.icon} className="h-3.5 w-3.5" />
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** One-tap switch in the header: flips between light and dark based on what is showing now. */
export function ThemeButton({ initial }: { initial: ThemePref }) {
  useThemePref(initial);
  const toggle = () => {
    const root = document.documentElement;
    const explicit = root.dataset.theme;
    const isDark = explicit ? explicit === "dark" : !window.matchMedia("(prefers-color-scheme: light)").matches;
    applyTheme(isDark ? "light" : "dark");
  };
  return (
    <button type="button" onClick={toggle} className="icon-chip h-9 w-9 text-fg-3 hover:text-fg" aria-label="লাইট / ডার্ক মোড বদলান" title="লাইট / ডার্ক মোড">
      {/* Both icons render; CSS shows the right one for the active theme, so there is no flash on load. */}
      <Icon name="sun" className="hidden h-[18px] w-[18px] light:block" />
      <Icon name="moon" className="h-[18px] w-[18px] light:hidden" />
    </button>
  );
}
