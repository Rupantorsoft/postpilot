import type { Metadata } from "next";
import { disconnectPageAction } from "./actions";
import { CheckTokensForm } from "./check-tokens-form";
import { Icon } from "@/components/icons";
import { MetaNotices } from "@/components/meta-notices";
import { PageAvatar } from "@/components/page-avatar";
import { PageHeader } from "@/components/page-header";
import { listPages } from "@/lib/data/pages";
import { canEdit, requireWorkspace } from "@/lib/data/session";
import { formatBst } from "@/lib/time";
import { ConfirmButton } from "@/components/confirm-button";
import { withBase } from "@/lib/base-path";

export const metadata: Metadata = { title: "পেজসমূহ" };

export default async function PagesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const workspace = await requireWorkspace();
  const pages = await listPages(workspace.id);
  const editable = canEdit(workspace.role);

  return (
    <>
      <PageHeader
        title="Facebook পেজসমূহ"
        description="কানেক্ট করা পেজ ও তাদের টোকেনের অবস্থা।"
        actions={
          editable && (
            <>
              {pages.length > 0 && (
                <CheckTokensForm />
              )}
              <a href={withBase("/api/meta/connect")} className="btn-primary btn-sm">
                <Icon name="facebook" className="h-4 w-4" /> Facebook পেজ কানেক্ট করুন
              </a>
            </>
          )
        }
      />
      <MetaNotices params={params} />
      <div id="check-tokens-result" aria-live="polite" className="mb-6 empty:hidden" />

      {pages.length === 0 ? (
        <div className="card text-center">
          <p className="text-fg-2">এখনো কোনো পেজ কানেক্ট করা হয়নি।</p>
          <p className="mt-1 text-sm text-fg-4">শুধু অফিসিয়াল Meta API ব্যবহার করা হয় — আপনার পাসওয়ার্ড আমরা কখনো দেখি না।</p>
          {editable && (
            <a href={withBase("/api/meta/connect")} className="btn-primary mt-5">
              <Icon name="facebook" className="h-4 w-4" /> Facebook পেজ কানেক্ট করুন
            </a>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {pages.map((p) => (
            <li key={p.id} className="card flex flex-wrap items-center gap-4">
              <PageAvatar name={p.page_name} url={p.page_picture_url} size={48} />
              <div className="min-w-32 flex-1">
                <p className="truncate font-semibold text-fg">{p.page_name}</p>
                {p.token_status === "active" ? (
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-success">
                    <Icon name="check" className="h-4 w-4" /> সংযোগ সক্রিয়
                  </p>
                ) : (
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-danger">
                    <Icon name="alert" className="h-4 w-4" /> অনুমতির মেয়াদ শেষ —{" "}
                    <a href={withBase("/api/meta/connect")} className="font-semibold underline">
                      আবার কানেক্ট করুন
                    </a>
                  </p>
                )}
                {p.token_checked_at && <p className="mt-0.5 text-xs text-fg-4">শেষ যাচাই: {formatBst(p.token_checked_at)}</p>}
              </div>
              {editable && (
                <form action={disconnectPageAction}>
                  <input type="hidden" name="id" value={p.id} />
                  <ConfirmButton
                    className="btn-ghost btn-sm"
                    message={`"${p.page_name}" ডিসকানেক্ট করবেন? এই পেজের টোকেন, শিডিউল করা ও পুরোনো সব পোস্ট মুছে যাবে।`}
                  >
                    ডিসকানেক্ট
                  </ConfirmButton>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
