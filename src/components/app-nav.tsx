"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/icons";

type Item = { href: string; label: string; short?: string; icon: IconName };

/** Only the daily destinations. Settings, all workspaces and "my posts" live in the profile menu; compose is the "নতুন পোস্ট" button. */
const ITEMS: Item[] = [
  { href: "/dashboard", label: "ওভারভিউ", icon: "home" },
  { href: "/studio", label: "AI স্টুডিও", short: "স্টুডিও", icon: "spark" },
  { href: "/calendar", label: "ক্যালেন্ডার", icon: "calendar" },
  { href: "/pages", label: "পেজ", icon: "facebook" },
];

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

/** Dims the clicked tab until the next page is ready, so a slow click still feels answered. */
function Pending({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={`contents ${pending ? "[&>*]:animate-pulse" : ""}`}>{children}</span>;
}

/** Desktop: a segmented pill in the middle of the top bar. */
export function TopNav() {
  const isActive = useIsActive();
  return (
    <nav aria-label="প্রধান নেভিগেশন" className="hidden lg:block">
      <ul className="flex items-center gap-0.5 rounded-full border border-fg/[0.07] bg-fg/[0.03] p-1">
        {ITEMS.map((item) => {
          const active = isActive(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm transition ${
                  active ? "bg-surface font-semibold text-fg shadow-sm ring-1 ring-fg/10" : "text-fg-3 hover:bg-fg/[0.05] hover:text-fg"
                }`}
              >
                <Pending>
                  <Icon name={item.icon} className={`hidden h-4 w-4 xl:block ${active ? "text-accent" : "text-fg-4"}`} />
                  <span>{item.label}</span>
                </Pending>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Phone and tablet: the same four tabs as an even row under the bar. */
export function MobileNav() {
  const isActive = useIsActive();
  return (
    <nav aria-label="প্রধান নেভিগেশন" className="px-3 pb-2 lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-4 gap-1 rounded-xl border border-fg/[0.07] bg-fg/[0.03] p-0.5">
        {ITEMS.map((item) => {
          const active = isActive(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center justify-center gap-1.5 rounded-[10px] px-1 py-1.5 text-[12px] transition ${
                  active ? "bg-surface font-semibold text-fg shadow-sm ring-1 ring-fg/10" : "text-fg-3 hover:text-fg"
                }`}
              >
                <Pending>
                  <Icon name={item.icon} className={`hidden h-4 w-4 min-[400px]:block ${active ? "text-accent" : "text-fg-4"}`} />
                  <span className="truncate">{item.short ?? item.label}</span>
                </Pending>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
