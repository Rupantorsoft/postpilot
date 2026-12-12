-- Platform admins: Rupantorsoft staff who manage every account from /admin.
-- Only the service role can read or change this table, so nobody can make
-- themselves an admin through the API. Add the first admin by hand:
--   insert into public.platform_admins (user_id)
--   select id from auth.users where email = '<admin email>';
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;
grant all on public.platform_admins to service_role;

-- Audit actions for what admins do to an account.
alter table public.audit_log drop constraint if exists audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (action in (
  'page.connect', 'page.disconnect', 'page.token_expired',
  'post.publish', 'post.publish_failed', 'post.delete',
  'account.delete', 'meta.deauthorize', 'meta.data_deletion',
  'workspace.create', 'workspace.delete',
  'admin.suspend', 'admin.restore', 'admin.token_limit'
));

-- Totals are summed in the database: the API returns at most 1,000 rows.
create or replace function public.admin_token_usage(since timestamptz, user_ids uuid[])
returns table (user_id uuid, tokens bigint)
language sql stable set search_path = '' as $$
  select e.user_id, sum(e.total_tokens)::bigint
  from public.ai_usage_events e
  where e.created_at >= since and e.user_id = any (user_ids)
  group by e.user_id;
$$;

create or replace function public.admin_overview(since timestamptz)
returns table (pages bigint, broken_pages bigint, tokens bigint)
language sql stable set search_path = '' as $$
  select
    (select count(*) from public.social_accounts),
    (select count(*) from public.social_accounts s where s.token_status <> 'active'),
    (select coalesce(sum(e.total_tokens), 0)::bigint from public.ai_usage_events e where e.created_at >= since);
$$;

revoke all on function public.admin_token_usage(timestamptz, uuid[]) from public, anon, authenticated;
revoke all on function public.admin_overview(timestamptz) from public, anon, authenticated;
grant execute on function public.admin_token_usage(timestamptz, uuid[]) to service_role;
grant execute on function public.admin_overview(timestamptz) to service_role;
