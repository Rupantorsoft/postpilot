import "server-only";

import { getServerSupabase } from "@/lib/supabase/server";

export type ConnectedPage = {
  id: string;
  page_id: string;
  page_name: string;
  page_picture_url: string | null;
  token_status: "active" | "expired" | "revoked";
  token_checked_at: string | null;
  created_at: string;
};

/** Never selects encrypted_page_token (the column is not even granted to users). */
export const PAGE_COLUMNS = "id, page_id, page_name, page_picture_url, token_status, token_checked_at, created_at";

export async function listPages(workspaceId: string): Promise<ConnectedPage[]> {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("social_accounts")
    .select(PAGE_COLUMNS)
    .eq("workspace_id", workspaceId)
    .order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []) as ConnectedPage[];
}
