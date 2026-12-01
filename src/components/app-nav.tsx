"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "@/components/icons";

const noop = () => () => {};
/** true only in the browser (portals need document.body). */
function useIsClient() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

type Item = { href: string; label: string; icon: IconName; soon?: boolean };

const SECTIONS: Array<{ title: string; items: Item[] }> = [
  {
    title: "প্রধান",
    items: [
      { href: "/dashboard", label: "ড্যাশবোর্ড", icon: "home" },
      { href: "/compose", label: "কম্পোজ", icon: "compose" },
      { href: "/calendar", label: "ক্যালেন্ডার", icon: "calendar" },
    ],
  },
  {
    title: "ম্যানেজ",
    items: [
      { href: "/pages", label: "পেজসমূহ", icon: "pages" },
      { href: "/chat", label: "AI চ্যাট", icon: "chat", soon: true },
      { href: "/settings", label: "সেটিংস", icon: "settings" },
    ],
  },
];

/** Tiny spinner shown inside the clicked link until the next page is ready. */
function PendingDot() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={`h-1.5 w-1.5 rounded-full bg-brand-400 transition-opacity duration-150 ${pending ? "animate-pulse opacity-100" : "opacity-0"}`}
    />
  );
}

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const isActive = useIsActive();
  return (
    <nav aria-label="প্রধান নেভিগেশন" className="space-y-6">
      {SECTIONS.map((section) => (
        <div key={section.title}>
          <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
            {section.title}
          </p>
          <ul className="space-y-1">
            {section.items.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-[15px] transition ${
                      active
                        ? "border-brand-400/25 bg-brand-400/[0.08] font-semibold text-white shadow-[inset_0_0_0_1px_rgba(34,205,240,0.05),0_0_24px_-12px_rgba(34,205,240,0.6)]"
                        : "border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-white"
                    }`}
                  >
                    <Icon
                      name={item.icon}
                      className={`h-5 w-5 ${active ? "text-brand-300" : "text-slate-500 group-hover:text-slate-300"}`}
                    />
                    <span className="flex-1">{item.label}</span>
                    <PendingDot />
                    {item.soon && (
                      <span className="rounded-md border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-500">
                        শীঘ্রই
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Mobile: menu button + slide-in drawer holding the same sidebar content. */
export function MobileDrawer({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const isClient = useIsClient();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("a, button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="icon-chip text-slate-300 hover:text-white lg:hidden"
        aria-label="মেনু খুলুন"
        aria-expanded={open}
        aria-controls="mobile-drawer"
        onClick={() => setOpen(true)}
      >
        <Icon name="menu" />
      </button>
      {isClient &&
        createPortal(
          <div
            className={`fixed inset-0 z-50 lg:hidden ${open ? "" : "pointer-events-none"}`}
            aria-hidden={!open}
          >
            <div
              className={`absolute inset-0 bg-ink-950/70 backdrop-blur-sm transition-opacity ${open ? "opacity-100" : "opacity-0"}`}
              onClick={() => setOpen(false)}
            />
            <div
              id="mobile-drawer"
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label="মেনু"
              className={`absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col p-3 transition-transform duration-300 ${open ? "translate-x-0" : "-translate-x-full"}`}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a")) setOpen(false);
              }}
            >
              <button
                type="button"
                className="icon-chip absolute top-6 right-6 z-10 text-slate-400 hover:text-white"
                aria-label="মেনু বন্ধ করুন"
                onClick={() => setOpen(false)}
              >
                <Icon name="x" />
              </button>
              {children}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
