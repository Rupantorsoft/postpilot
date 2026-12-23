-- Post Pilot shares its logins (auth.users) with ReachFlow, BazarOS and the
-- website. This migration keeps two Post Pilot actions inside Post Pilot:
--   * suspending an account no longer bans the shared login
--   * deleting an account keeps the login when another product still uses it
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1) Suspension
-- ---------------------------------------------------------------------------
create table if not exists public.postpilot_suspensions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.postpilot_suspensions enable row level security;
drop policy if exists postpilot_suspensions_select_own on public.postpilot_suspensions;
create policy postpilot_suspensions_select_own on public.postpilot_suspensions for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.postpilot_suspensions from anon, authenticated;
grant select (user_id) on public.postpilot_suspensions to authenticated;
grant all on public.postpilot_suspensions to service_role;

-- Every Post Pilot policy asks one of these two, so a suspended person loses
-- all workspace data at once, even with a token that is still valid.
create or replace function public.is_workspace_member(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  ) and not exists (select 1 from public.postpilot_suspensions s where s.user_id = (select auth.uid()));
$$;

create or replace function public.has_workspace_role(ws uuid, roles public.workspace_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid()) and m.role = any (roles)
  ) and not exists (select 1 from public.postpilot_suspensions s where s.user_id = (select auth.uid()));
$$;

-- ---------------------------------------------------------------------------
-- 2) Account deletion
-- ---------------------------------------------------------------------------

-- Does another Rupantorsoft product hold something for this login? The other
-- products' tables are looked up by name because they are created by another
-- repository and are missing in local development.
create or replace function public.postpilot_login_used_elsewhere(p_user uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  c record;
  v_found boolean;
begin
  for c in select * from (values
    ('public.reachflow_wallets',             'user_id = $1 and balance_bdt > 0'),
    ('public.reachflow_wallet_transactions', 'user_id = $1'),
    ('public.reachflow_orders',              'user_id = $1'),
    ('public.reachflow_admins',              'user_id = $1'),
    ('public.business_members',              'user_id = $1'),
    ('public.businesses',                    'created_by = $1'),
    ('app_private.platform_admins',          'user_id = $1'),
    ('cms.members',                          'user_id = $1')
  ) as t (tbl, cond) loop
    continue when to_regclass(c.tbl) is null;
    execute format('select exists (select 1 from %s where %s)', c.tbl, c.cond) into v_found using p_user;
    if v_found then return true; end if;
  end loop;
  return false;
end $$;

-- Removes everything Post Pilot holds about a person and leaves the login.
-- Does what deleting the auth.users row would do, for our tables only.
create or replace function public.postpilot_delete_data(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.workspaces where owner_id = p_user;          -- pages, tokens, posts, members and usage cascade
  delete from public.workspace_members where user_id = p_user;    -- other people's workspaces
  delete from public.platform_admins where user_id = p_user;
  delete from public.profiles where id = p_user;
  -- What they made in other people's workspaces stays there, without their name.
  update public.posts set created_by = null where created_by = p_user;
  update public.posts set approved_by = null where approved_by = p_user;
  update public.social_accounts set connected_by = null where connected_by = p_user;
  update public.ai_usage_events set user_id = null where user_id = p_user;
  update public.audit_log set actor_id = null where actor_id = p_user;
end $$;

-- The sign-up trigger gives each new login a profile and a workspace. Someone
-- who deleted their Post Pilot data and opens the app again needs them once
-- more. Does nothing for a person who has a workspace or is suspended.
create or replace function public.postpilot_start_again(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_ws uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('postpilot_start:' || p_user::text, 0));
  if exists (select 1 from public.workspace_members m where m.user_id = p_user)
     or exists (select 1 from public.postpilot_suspensions s where s.user_id = p_user) then
    return;
  end if;
  select coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
                  nullif(split_part(coalesce(u.email, ''), '@', 1), ''), 'Post Pilot')
    into v_name from auth.users u where u.id = p_user;
  if v_name is null then return; end if;                          -- no such login

  insert into public.profiles (id, full_name) values (p_user, v_name) on conflict (id) do nothing;
  insert into public.workspaces (name, owner_id) values (left(v_name, 120), p_user) returning id into v_ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (v_ws, p_user, 'owner');
end $$;

revoke all on function public.postpilot_login_used_elsewhere(uuid), public.postpilot_delete_data(uuid), public.postpilot_start_again(uuid)
  from public, anon, authenticated;
grant execute on function public.postpilot_login_used_elsewhere(uuid), public.postpilot_delete_data(uuid), public.postpilot_start_again(uuid)
  to service_role;

notify pgrst, 'reload schema';
