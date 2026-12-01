"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { ThemeSegment } from "@/components/theme-toggle";
import type { ThemePref } from "@/lib/theme";

type Props = {
  name: string;
  email: string;
  initials: string;
  theme: ThemePref;
  /** "header": avatar button, menu opens below. "sidebar": full user card, menu opens above. */
  variant: "header" | "sidebar";
};

const LINKS: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/settings", label: "প্রোফাইল ও সেটিংস", icon: "settings" },
  { href: "/workspaces", label: "ওয়ার্কস্পেস", icon: "layers" },
  { href: "/pages", label: "Facebook পেজসমূহ", icon: "facebook" },
  { href: "/calendar?view=list", label: "আমার পোস্ট", icon: "calendar" },
];

export function ProfileMenu({ name, email, initials, theme, variant }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = Array.from(root.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
        if (!items.length) return;
        e.preventDefault();
        const i = items.indexOf(document.activeElement as HTMLElement);
        const next = e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
        items[next].focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    root.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const avatar = (size: string) => (
    <span
      className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-iris-500 font-display font-bold text-white`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );

  return (
    <div ref={root} className={`relative ${variant === "sidebar" ? "w-full" : ""}`}>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className={
          variant === "header"
            ? "flex items-center rounded-full ring-2 ring-transparent transition hover:ring-brand-400/40 focus-visible:ring-brand-400"
            : `flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${
                open ? "border-brand-400/30 bg-brand-400/[0.06]" : "border-fg/[0.06] bg-fg/[0.02] hover:border-fg/15 hover:bg-fg/[0.04]"
              }`
        }
      >
        <span className="sr-only">অ্যাকাউন্ট মেনু</span>
        {variant === "header" ? (
          avatar("h-9 w-9 text-xs")
        ) : (
          <>
            {avatar("h-10 w-10 text-sm")}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-fg">{name}</span>
              <span className="block truncate text-xs text-fg-4">{email}</span>
            </span>
            <Icon name="arrow-up" className={`h-4 w-4 text-fg-4 transition-transform ${open ? "" : "rotate-180"}`} />
          </>
        )}
      </button>

      <div
        id={menuId}
        role="menu"
        aria-label="অ্যাকাউন্ট"
        hidden={!open}
        className={`absolute z-50 w-64 overflow-hidden rounded-2xl border border-fg/10 bg-raised/95 p-1.5 shadow-[var(--pp-shadow-pop)] backdrop-blur-xl ${
          variant === "header" ? "top-full right-0 mt-2" : "bottom-full left-0 mb-2 w-full"
        }`}
      >
        <div className="flex items-center gap-3 px-3 py-3">
          {avatar("h-10 w-10 text-sm")}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-fg">{name}</p>
            <p className="truncate text-xs text-fg-4">{email}</p>
          </div>
        </div>
        <div className="my-1 h-px bg-fg/[0.06]" />
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-fg-2 outline-none hover:bg-fg/[0.05] hover:text-fg focus-visible:bg-fg/[0.06] focus-visible:text-fg"
          >
            <Icon name={l.icon} className="h-4 w-4 text-fg-4" />
            {l.label}
          </Link>
        ))}
        <div className="my-1 h-px bg-fg/[0.06]" />
        <div className="px-2 py-2">
          <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-wider text-fg-5 uppercase">থিম</p>
          <ThemeSegment initial={theme} />
        </div>
        <div className="my-1 h-px bg-fg/[0.06]" />
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            role="menuitem"
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-danger outline-none hover:bg-rose-500/10 focus-visible:bg-rose-500/10"
          >
            <Icon name="logout" className="h-4 w-4" />
            লগআউট
          </button>
        </form>
      </div>
    </div>
  );
}
