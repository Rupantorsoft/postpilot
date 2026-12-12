import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { PageSelectForm } from "./select-form";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/data/session";
import { PENDING_COOKIE, openCookie, type PendingConnection } from "@/lib/meta/cookies";
import { GraphError } from "@/lib/meta/graph";
import { getGraph } from "@/lib/meta/server";
import { getAdminSupabase } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "পেজ বেছে নিন" };

export default async function SelectPagesPage() {
  const user = await requireUser();
  const pending = openCookie<PendingConnection>((await cookies()).get(PENDING_COOKIE)?.value, "pending");

  if (!pending || pending.uid !== user.id) {
    console.warn("Meta page select: pending connection missing or for another user", { hasPending: Boolean(pending) });
    return (
      <div className="card mx-auto max-w-lg text-center">
        <p className="notice-error" role="alert">
          সংযোগের সময় পেরিয়ে গেছে। আবার চেষ্টা করুন।
        </p>
        <Link href="/pages" className="btn-primary mt-5">
          পেজসমূহে ফিরে যান
        </Link>
      </div>
    );
  }

  const { data: target } = pending.admin
    ? await getAdminSupabase().from("workspaces").select("name").eq("id", pending.ws).maybeSingle()
    : { data: null };

  let pages: Array<{ id: string; name: string; canPublish: boolean; pictureUrl: string | null }> = [];
  let loadError = false;
  try {
    pages = (await getGraph().listPages(pending.userToken)).map(({ id, name, canPublish, pictureUrl }) => ({ id, name, canPublish, pictureUrl }));
    console.info("Meta page select: pages found", { total: pages.length, publishable: pages.filter((p) => p.canPublish).length });
    if (pages.length === 0) {
      const granted = await getGraph().grantedPermissions(pending.userToken).catch(() => null);
      console.info("Meta page select: granted permissions", granted?.data.map((p) => `${p.permission}:${p.status}`).join(",") ?? "unknown");
    }
  } catch (err) {
    console.error("Meta listPages failed (select page)", err instanceof GraphError ? `${err.kind} ${err.code} ${err.message}` : err);
    loadError = true;
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="কোন পেজগুলো কানেক্ট করবেন?" description={target ? `পেজগুলো "${target.name}" ওয়ার্কস্পেসে কানেক্ট হবে।` : "যে পেজগুলোতে Post Pilot পোস্ট করবে সেগুলো বেছে নিন।"} />
      {loadError ? (
        <p className="notice-error" role="alert">
          Facebook থেকে পেজের তালিকা আনা যায়নি। আবার চেষ্টা করুন।
        </p>
      ) : pages.length === 0 ? (
        <div className="card text-center">
          <p>আপনার Facebook অ্যাকাউন্টে কোনো পেজ পাওয়া যায়নি। পেজ তৈরি করে বা অ্যাডমিন অনুমতি নিয়ে আবার চেষ্টা করুন।</p>
          <Link href="/pages" className="btn-ghost mt-5">
            ফিরে যান
          </Link>
        </div>
      ) : (
        // Tokens never leave the server: only id/name/picture go to the client.
        <PageSelectForm pages={pages} />
      )}
    </div>
  );
}
