import "server-only";

import { decryptToken } from "@/lib/crypto";
import { serverEnv } from "@/lib/env";
import { GraphError } from "@/lib/meta/graph";
import { getGraph } from "@/lib/meta/server";
import { getAdminSupabase } from "@/lib/supabase/admin";

export type TokenCheckState = { ok: boolean; message: string; at: number } | null;

/**
 * Asks Graph whether each Page token in these workspaces still works and
 * stores the answer. The caller must have checked access to the workspaces.
 */
export async function checkPageTokens(workspaceIds: string[]): Promise<NonNullable<TokenCheckState>> {
  const at = Date.now();
  const db = getAdminSupabase();
  const { data: accounts, error } = await db.from("social_accounts").select("id, page_id, encrypted_page_token").in("workspace_id", workspaceIds);
  if (error) return { ok: false, message: "পেজের তথ্য আনা যায়নি। আবার চেষ্টা করুন।", at };
  if (!accounts || accounts.length === 0) return { ok: false, message: "যাচাই করার মতো কোনো কানেক্ট করা পেজ নেই।", at };

  const key = serverEnv("TOKEN_ENCRYPTION_KEY");
  const graph = getGraph();
  const results = await Promise.all(
    accounts.map(async (a): Promise<"active" | "expired" | "failed"> => {
      let status: "active" | "expired";
      try {
        await graph.checkPageToken(a.page_id, decryptToken(a.encrypted_page_token, key));
        status = "active";
      } catch (err) {
        if (err instanceof GraphError && (err.kind === "token_expired" || err.kind === "permission")) status = "expired";
        else {
          console.error("checkPageTokens: could not verify page", a.page_id, err);
          return "failed"; // transient / undecryptable: leave the stored status unchanged
        }
      }
      const { error: upErr } = await db
        .from("social_accounts")
        .update({ token_status: status, token_checked_at: new Date().toISOString() })
        .eq("id", a.id);
      return upErr ? "failed" : status;
    }),
  );

  const count = (s: string) => results.filter((r) => r === s).length;
  const expired = count("expired");
  const failed = count("failed");
  const parts = [`${count("active")}টি সক্রিয়`];
  if (expired) parts.push(`${expired}টির মেয়াদ শেষ — আবার কানেক্ট করুন`);
  if (failed) parts.push(`${failed}টি যাচাই করা যায়নি (পরে আবার চেষ্টা করুন)`);
  return { ok: expired === 0 && failed === 0, message: `টোকেন যাচাই শেষ: ${parts.join(", ")}।`, at };
}
