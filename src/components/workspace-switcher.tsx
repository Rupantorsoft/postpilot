"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { openWorkspaceAction } from "@/app/(app)/workspaces/actions";
import { Icon } from "@/components/icons";
import { PageStack } from "@/components/page-stack";
import { WorkspaceTile } from "@/components/workspace-tile";
import { toBengaliDigits } from "@/lib/time";

export type SwitcherWorkspace = {
  id: string;
  name: string;
  role: "owner" | "editor" | "approver";
  pages: Array<{ id: string; page_name: string; page_picture_url: string | null }>;
};

const ROLE: Record<SwitcherWorkspace["role"], string> = { owner: "মালিক", editor: "এডিটর", approver: "অনুমোদক" };

function pageCount(n: number) {
  return n === 0 ? "কোনো পেজ নেই" : `${toBengaliDigits(n)}টি পেজ`;
}

function Row({ ws, active }: { ws: SwitcherWorkspace; active: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      role="menuitem"
      aria-current={active ? "true" : undefined}
      className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left outline-none transition hover:bg-fg/[0.05] focus-visible:bg-fg/[0.06] ${active ? "bg-fg/[0.04]" : ""}`}
    >
      <WorkspaceTile id={ws.id} name={ws.name} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-fg">{ws.name}</span>
        <span className="block text-xs text-fg-4">
          {pageCount(ws.pages.length)} · {ROLE[ws.role]}
        </span>
      </span>
      <PageStack pages={ws.pages} size={18} max={2} />
      {pending ? (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-label="খুলছে" />
      ) : (
        active && <Icon name="check" className="h-4 w-4 text-accent" />
      )}
    </button>
  );
}

/** Top-bar control to see every workspace (project) and jump between them. */
export function WorkspaceSwitcher({ workspaces, activeId }: { workspaces: SwitcherWorkspace[]; activeId: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const active = workspaces.find((w) => w.id === activeId) ?? workspaces[0];

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!active) return null;
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        title={active.name}
        className={`flex min-w-0 max-w-[15rem] items-center gap-2.5 rounded-full border py-1 pr-2.5 pl-1 text-left transition ${
          open ? "border-brand-400/30 bg-brand-400/[0.06]" : "border-fg/[0.07] bg-fg/[0.02] hover:border-fg/15 hover:bg-fg/[0.04]"
        }`}
      >
        <WorkspaceTile id={active.id} name={active.name} size="sm" />
        <span className="sr-only">ওয়ার্কস্পেস: </span>
        <span className="hidden min-w-0 truncate text-sm font-semibold text-fg sm:block lg:hidden xl:block">{active.name}</span>
        <Icon name="chevrons" className="h-4 w-4 shrink-0 text-fg-4" />
      </button>

      <div
        id={menuId}
        role="menu"
        aria-label="ওয়ার্কস্পেস বদলান"
        hidden={!open}
        className="absolute top-full left-0 z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-fg/10 bg-raised/95 p-1.5 shadow-[var(--pp-shadow-pop)] backdrop-blur-xl"
      >
        <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wider text-fg-5 uppercase">আপনার ওয়ার্কস্পেস</p>
        <div className="max-h-72 overflow-y-auto">
          {workspaces.map((ws) => (
            <form key={ws.id} action={openWorkspaceAction}>
              <input type="hidden" name="id" value={ws.id} />
              <Row ws={ws} active={ws.id === active.id} />
            </form>
          ))}
        </div>
        <div className="my-1 h-px bg-fg/[0.06]" />
        <Link
          href="/workspaces"
          role="menuitem"
          onClick={() => setOpen(false)}
          className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm text-fg-2 outline-none hover:bg-fg/[0.05] hover:text-fg focus-visible:bg-fg/[0.06]"
        >
          <Icon name="layers" className="h-4 w-4 text-fg-4" /> সব ওয়ার্কস্পেস
        </Link>
        <Link
          href="/workspaces?new=1#new"
          role="menuitem"
          onClick={() => setOpen(false)}
          className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm text-fg-2 outline-none hover:bg-fg/[0.05] hover:text-fg focus-visible:bg-fg/[0.06]"
        >
          <Icon name="plus" className="h-4 w-4 text-fg-4" /> নতুন ওয়ার্কস্পেস
        </Link>
      </div>
    </div>
  );
}
