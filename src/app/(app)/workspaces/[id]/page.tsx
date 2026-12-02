import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { openWorkspaceAction } from "../actions";
import { DeleteWorkspace } from "./delete-form";
import { Icon, type IconName } from "@/components/icons";
import { PageAvatar } from "@/components/page-avatar";
import { WorkspaceTile } from "@/components/workspace-tile";
import { listPages } from "@/lib/data/pages";
import { canEdit, listWorkspaces, requireWorkspace } from "@/lib/data/session";
import { formatBst, toBengaliDigits } from "@/lib/time";
import { withBase } from "@/lib/base-path";

export const metadata: Metadata = { title: "ওয়ার্কস্পেস" };

const SOON: Array<{ name: string; icon: IconName }> = [
  { name: "Instagram", icon: "instagram" },
  { name: "TikTok", icon: "send" },
  { name: "YouTube", icon: "image" },
];

export default async function WorkspacePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const [{ id }, sp, all, active] = await Promise.all([params, searchParams, listWorkspaces(), requireWorkspace()]);
  const ws = all.find((w) => w.id === id);
  if (!ws) notFound();
  const pages = await listPages(ws.id);
  const isActive = ws.id === active.id;
  const editable = canEdit(ws.role);

  return (
    <>
      <nav aria-label="ব্রেডক্রাম্ব" className="mb-4 text-sm text-fg-4">
        <Link href="/workspaces" className="hover:text-fg">
          ওয়ার্কস্পেস
        </Link>
        <span className="mx-2 text-fg-5">/</span>
        <span className="text-fg-2">{ws.name}</span>
      </nav>

      {sp.created === "1" && (
        <p className="notice-success mb-6" role="status">
          “{ws.name}” তৈরি হয়েছে। এখন এখানে আপনার Facebook পেজ কানেক্ট করুন।
        </p>
      )}

      <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <WorkspaceTile id={ws.id} name={ws.name} size="lg" />
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-fg">{ws.name}</h1>
            <p className="mt-1 text-fg-4">
              {pages.length ? `${toBengaliDigits(pages.length)}টি কানেক্টেড পেজ` : "এখনো কোনো পেজ কানেক্ট করা হয়নি"}
              {isActive && <span className="ml-2 rounded-full bg-brand-400/10 px-2 py-0.5 text-xs font-semibold text-accent">সক্রিয়</span>}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {isActive ? (
            editable && (
              // Full navigation: this route hands off to Facebook Login.
              <a href={withBase("/api/meta/connect")} className="btn-primary btn-sm rounded-xl">
                <Icon name="plus" className="h-4 w-4" /> পেজ কানেক্ট করুন
              </a>
            )
          ) : (
            <form action={openWorkspaceAction}>
              <input type="hidden" name="id" value={ws.id} />
              <button className="btn-primary btn-sm rounded-xl">এই ওয়ার্কস্পেসে কাজ করুন</button>
            </form>
          )}
        </div>
      </div>

      <section className="panel p-5 sm:p-6" aria-labelledby="fb-pages">
        <div className="mb-5 flex items-center gap-3">
          <span className="icon-chip border-[#1877f2]/25 bg-[#1877f2]/10 text-[#1877f2] light:text-[#1360c4]">
            <Icon name="facebook" />
          </span>
          <div>
            <h2 id="fb-pages" className="card-title mb-0">
              Facebook পেজ
            </h2>
            <p className="card-subtitle">এই ওয়ার্কস্পেসে কানেক্ট করা পেজসমূহ</p>
          </div>
        </div>

        {pages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-fg/10 px-6 py-10 text-center">
            <p className="text-fg-2">এই ওয়ার্কস্পেসে এখনো কোনো পেজ নেই।</p>
            <p className="mt-1 text-sm text-fg-4">শুধু অফিসিয়াল Meta API — আপনার পাসওয়ার্ড আমরা কখনো দেখি না।</p>
          </div>
        ) : (
          <ul className="divide-y divide-fg/[0.06]">
            {pages.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-4 py-3.5 first:pt-0 last:pb-0">
                <PageAvatar name={p.page_name} url={p.page_picture_url} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-fg">{p.page_name}</p>
                  <p className="text-xs text-fg-4">
                    কানেক্ট: {formatBst(p.created_at)}
                    {p.token_checked_at && <> · শেষ যাচাই: {formatBst(p.token_checked_at)}</>}
                  </p>
                </div>
                {p.token_status === "active" ? (
                  <span className="flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-success">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> সক্রিয়
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 rounded-full border border-rose-400/20 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-danger">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-400" /> আবার কানেক্ট প্রয়োজন
                  </span>
                )}
                <a
                  href={`https://www.facebook.com/${encodeURIComponent(p.page_id)}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="icon-chip h-9 w-9 text-fg-4 hover:text-fg"
                  aria-label={`${p.page_name} Facebook-এ খুলুন`}
                >
                  <Icon name="external" className="h-4 w-4" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-4" aria-labelledby="more-sources">
        <h2 id="more-sources" className="mb-3 text-sm font-semibold text-fg-3">
          আরও প্ল্যাটফর্ম
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {SOON.map((s) => (
            <li key={s.name} className="panel flex items-center gap-3 p-4 opacity-80">
              <span className="icon-chip h-9 w-9 text-fg-4">
                <Icon name={s.icon} className="h-4 w-4" />
              </span>
              <span className="flex-1 text-sm font-medium text-fg-2">{s.name}</span>
              <span className="rounded-md border border-fg/10 px-1.5 py-0.5 text-[10px] text-fg-4">শীঘ্রই</span>
            </li>
          ))}
        </ul>
      </section>

      {ws.isOwner && <DeleteWorkspace id={ws.id} name={ws.name} onlyOne={all.length === 1} />}
    </>
  );
}
