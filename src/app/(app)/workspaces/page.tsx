import type { Metadata } from "next";
import { openWorkspaceAction } from "./actions";
import { CreateWorkspaceForm } from "./create-form";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { PageStack } from "@/components/page-stack";
import { WorkspaceTile } from "@/components/workspace-tile";
import { listWorkspaces, requireWorkspace } from "@/lib/data/session";
import { toBengaliDigits } from "@/lib/time";

export const metadata: Metadata = { title: "ওয়ার্কস্পেস" };

const ROLE = { owner: "মালিক", editor: "এডিটর", approver: "অনুমোদক" } as const;

export default async function WorkspacesPage({ searchParams }: { searchParams: Promise<{ new?: string; deleted?: string }> }) {
  const [workspaces, active, sp] = await Promise.all([listWorkspaces(), requireWorkspace(), searchParams]);
  return (
    <>
      <PageHeader title="ওয়ার্কস্পেস" description="প্রতিটি ব্র্যান্ড বা ক্লায়েন্টের জন্য আলাদা ওয়ার্কস্পেস — নিজস্ব পেজ, পোস্ট ও ক্যালেন্ডার সহ।" />
      {sp.deleted === "1" && (
        <p className="notice-success mb-6" role="status">
          ওয়ার্কস্পেসটি মুছে ফেলা হয়েছে।
        </p>
      )}

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {workspaces.map((ws) => {
          const isActive = ws.id === active.id;
          const expired = ws.pages.filter((p) => p.token_status !== "active").length;
          return (
            <li key={ws.id}>
              <form action={openWorkspaceAction} className="h-full">
                <input type="hidden" name="id" value={ws.id} />
                <button
                  type="submit"
                  className={`panel group flex h-full w-full flex-col gap-5 p-5 text-left transition hover:-translate-y-0.5 hover:border-brand-400/30 ${isActive ? "border-brand-400/30" : ""}`}
                >
                  <span className="flex items-start gap-3">
                    <WorkspaceTile id={ws.id} name={ws.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-fg">{ws.name}</span>
                      <span className="text-xs text-fg-4">{ROLE[ws.role]}</span>
                    </span>
                    {isActive && <span className="rounded-full bg-brand-400/10 px-2 py-0.5 text-[11px] font-semibold text-accent">সক্রিয়</span>}
                  </span>
                  <span className="mt-auto flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-sm text-fg-3">
                      <Icon name="facebook" className="h-4 w-4 text-fg-4" />
                      {ws.pages.length ? `${toBengaliDigits(ws.pages.length)}টি পেজ` : "কোনো পেজ নেই"}
                      {expired > 0 && <span className="text-xs text-danger">· {toBengaliDigits(expired)}টির মেয়াদ শেষ</span>}
                    </span>
                    <PageStack pages={ws.pages} size={26} />
                  </span>
                  <span className="flex items-center gap-1 text-sm font-medium text-accent">
                    পেজ ও বিস্তারিত দেখুন <Icon name="arrow-right" className="h-4 w-4 transition group-hover:translate-x-0.5" />
                  </span>
                </button>
              </form>
            </li>
          );
        })}
      </ul>

      <section id="new" className="panel mt-6 p-5 sm:p-6" aria-labelledby="new-ws">
        <h2 id="new-ws" className="card-title">
          নতুন ওয়ার্কস্পেস
        </h2>
        <p className="card-subtitle mb-4">একটি নাম দিন — তারপর সেখানে Facebook পেজ কানেক্ট করুন।</p>
        <CreateWorkspaceForm autoFocus={sp.new === "1"} />
      </section>
    </>
  );
}
