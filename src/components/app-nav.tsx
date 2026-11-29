"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons";

const ITEMS = [
  { href: "/dashboard", label: "ড্যাশবোর্ড", icon: "home" as const },
  { href: "/chat", label: "AI চ্যাট", icon: "chat" as const, soon: true },
  { href: "/calendar", label: "ক্যালেন্ডার", icon: "calendar" as const },
  { href: "/compose", label: "কম্পোজ", icon: "compose" as const },
  { href: "/pages", label: "পেজসমূহ", icon: "pages" as const },
  { href: "/settings", label: "সেটিংস", icon: "settings" as const },
];

export function AppNav({ variant }: { variant: "sidebar" | "bar" }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  if (variant === "bar") {
    return (
      <nav aria-label="প্রধান নেভিগেশন" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-3">
        {ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(item.href) ? "page" : undefined}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ${
              isActive(item.href) ? "bg-brand-400/15 text-brand-200" : "text-slate-400 hover:text-white"
            }`}
          >
            <Icon name={item.icon} className="h-4 w-4" />
            {item.label}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label="প্রধান নেভিগেশন" className="space-y-1">
      {ITEMS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(item.href) ? "page" : undefined}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition ${
            isActive(item.href) ? "bg-brand-400/10 font-semibold text-brand-200" : "text-slate-400 hover:bg-white/5 hover:text-white"
          }`}
        >
          <Icon name={item.icon} />
          <span className="flex-1">{item.label}</span>
          {item.soon && <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-slate-500">শীঘ্রই</span>}
        </Link>
      ))}
    </nav>
  );
}
