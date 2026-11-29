import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { PageSelectForm } from "./select-form";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/data/session";
import { PENDING_COOKIE, openCookie, type PendingConnection } from "@/lib/meta/cookies";
import { getGraph } from "@/lib/meta/server";

export const metadata: Metadata = { title: "পেজ বেছে নিন" };

export default async function SelectPagesPage() {
  const user = await requireUser();
  const pending = openCookie<PendingConnection>((await cookies()).get(PENDING_COOKIE)?.value, "pending");

  if (!pending || pending.uid !== user.id) {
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

  let pages: Array<{ id: string; name: string; canPublish: boolean; pictureUrl: string | null }> = [];
  let loadError = false;
  try {
    pages = (await getGraph().listPages(pending.userToken)).map(({ id, name, canPublish, pictureUrl }) => ({ id, name, canPublish, pictureUrl }));
  } catch {
    loadError = true;
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="কোন পেজগুলো কানেক্ট করবেন?" description="যে পেজগুলোতে Post Pilot পোস্ট করবে সেগুলো বেছে নিন।" />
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
