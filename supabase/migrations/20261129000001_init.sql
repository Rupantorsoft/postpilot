-- Post Pilot — Phase 1 schema.
-- Before writing this migration we checked the live project
-- (byekvckxvsqsxpsiefzl): none of these public tables existed. Every
-- statement is still written to be safe to re-run (IF NOT EXISTS /
-- CREATE OR REPLACE), and the auth trigger uses a Post Pilot specific name
-- so it can never replace an unrelated trigger.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.workspace_role as enum ('owner', 'editor', 'approver');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.post_status as enum
    ('draft', 'approved', 'scheduled', 'publishing', 'published', 'failed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.token_status as enum ('active', 'expired', 'revoked');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  locale text not null default 'bn',
  timezone text not null default 'Asia/Dhaka',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- workspaces + members
-- ---------------------------------------------------------------------------
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists workspaces_owner_idx on public.workspaces (owner_id);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.workspace_role not null default 'editor',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index if not exists workspace_members_user_idx on public.workspace_members (user_id);

-- SECURITY DEFINER so RLS policies can call these without recursing into
-- workspace_members' own policies.
create or replace function public.is_workspace_member(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(ws uuid, roles public.workspace_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid()) and m.role = any (roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, public.workspace_role[]) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated, service_role;
grant execute on function public.has_workspace_role(uuid, public.workspace_role[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- social_accounts (connected Facebook Pages)
-- ---------------------------------------------------------------------------
create table if not exists public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  provider text not null default 'facebook' check (provider = 'facebook'),
  fb_user_id text not null,
  page_id text not null,
  page_name text not null,
  page_picture_url text,
  -- AES-256-GCM ciphertext (see src/lib/crypto.ts). Never granted to clients.
  encrypted_page_token text not null,
  token_status public.token_status not null default 'active',
  token_checked_at timestamptz,
  connected_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, provider, page_id)
);
create index if not exists social_accounts_fb_user_idx on public.social_accounts (fb_user_id);

drop trigger if exists social_accounts_updated_at on public.social_accounts;
create trigger social_accounts_updated_at before update on public.social_accounts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- posts
-- ---------------------------------------------------------------------------
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  social_account_id uuid references public.social_accounts (id) on delete cascade,
  caption text not null default '' check (char_length(caption) <= 63206),
  first_comment text check (first_comment is null or char_length(first_comment) <= 8000),
  -- [{ "path": "<workspace_id>/<uuid>.jpg", "type": "image", "mime": "image/jpeg" }]
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array'),
  status public.post_status not null default 'draft',
  scheduled_at timestamptz,
  published_at timestamptz,
  fb_post_id text,
  fb_comment_id text,
  attempts int not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz,
  last_error text,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scheduled_needs_time check (status <> 'scheduled' or scheduled_at is not null),
  constraint scheduled_needs_page check (status not in ('scheduled', 'publishing') or social_account_id is not null)
);
create index if not exists posts_workspace_time_idx on public.posts (workspace_id, scheduled_at);
create index if not exists posts_due_idx on public.posts (scheduled_at) where status = 'scheduled';

drop trigger if exists posts_updated_at on public.posts;
create trigger posts_updated_at before update on public.posts
  for each row execute function public.set_updated_at();

-- Users (role "authenticated") may only move posts between user-controlled
-- states. Only the publisher (service role) can mark a post publishing,
-- published or failed, and a post in flight or already published is frozen.
create or replace function public.posts_guard_user_changes()
returns trigger language plpgsql as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status in ('publishing', 'published') then
    raise exception 'posts: a % post cannot be edited', old.status using errcode = '42501';
  end if;

  if new.status not in ('draft', 'approved', 'scheduled', 'cancelled') then
    raise exception 'posts: status % can only be set by the publisher', new.status
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' then
    if new.fb_post_id is distinct from old.fb_post_id
       or new.fb_comment_id is distinct from old.fb_comment_id
       or new.published_at is distinct from old.published_at
       or new.attempts is distinct from old.attempts then
      raise exception 'posts: publisher fields are read-only' using errcode = '42501';
    end if;
    -- Rescheduling or re-approving a failed post resets the retry counter.
    if new.status = 'scheduled' and old.status <> 'scheduled' then
      new.attempts := 0;
      new.next_attempt_at := null;
      new.last_error := null;
    end if;
  else
    if new.fb_post_id is not null or new.published_at is not null or new.attempts <> 0 then
      raise exception 'posts: publisher fields are read-only' using errcode = '42501';
    end if;
  end if;

  if new.status in ('approved', 'scheduled') and (tg_op = 'INSERT' or old.status not in ('approved', 'scheduled')) then
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;

  -- A post can only target a Page connected to the same workspace.
  if new.social_account_id is not null and not exists (
    select 1 from public.social_accounts s
    where s.id = new.social_account_id and s.workspace_id = new.workspace_id
  ) then
    raise exception 'posts: page does not belong to this workspace' using errcode = '42501';
  end if;

  return new;
end $$;

drop trigger if exists posts_guard on public.posts;
create trigger posts_guard before insert or update on public.posts
  for each row execute function public.posts_guard_user_changes();

-- ---------------------------------------------------------------------------
-- audit_log
-- ---------------------------------------------------------------------------
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  workspace_id uuid references public.workspaces (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (action in (
    'page.connect', 'page.disconnect', 'page.token_expired',
    'post.publish', 'post.publish_failed', 'post.delete',
    'account.delete', 'meta.deauthorize', 'meta.data_deletion'
  )),
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_log_workspace_idx on public.audit_log (workspace_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Meta data deletion requests (public status page, service role only)
-- ---------------------------------------------------------------------------
create table if not exists public.data_deletion_requests (
  confirmation_code text primary key,
  fb_user_id text not null,
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  pages_deleted int not null default 0,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.social_accounts enable row level security;
alter table public.posts enable row level security;
alter table public.audit_log enable row level security;
alter table public.data_deletion_requests enable row level security;

-- profiles: a user sees and edits only their own row.
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- workspaces
drop policy if exists workspaces_select_member on public.workspaces;
create policy workspaces_select_member on public.workspaces for select to authenticated
  using (public.is_workspace_member(id));
drop policy if exists workspaces_update_owner on public.workspaces;
create policy workspaces_update_owner on public.workspaces for update to authenticated
  using (public.has_workspace_role(id, array['owner']::public.workspace_role[]))
  with check (owner_id = (select auth.uid()));

-- workspace_members: members see their workspace's roster.
drop policy if exists members_select on public.workspace_members;
create policy members_select on public.workspace_members for select to authenticated
  using (public.is_workspace_member(workspace_id));

-- social_accounts: members read (token column is not granted, see below);
-- owners/editors may disconnect. Inserts/updates go through the server.
drop policy if exists social_select on public.social_accounts;
create policy social_select on public.social_accounts for select to authenticated
  using (public.is_workspace_member(workspace_id));
drop policy if exists social_delete on public.social_accounts;
create policy social_delete on public.social_accounts for delete to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));

-- posts
drop policy if exists posts_select on public.posts;
create policy posts_select on public.posts for select to authenticated
  using (public.is_workspace_member(workspace_id));
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated
  with check (
    public.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[])
    and created_by = (select auth.uid())
  );
drop policy if exists posts_update on public.posts;
create policy posts_update on public.posts for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));
drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts for delete to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));

-- audit_log: owners can read their workspace's log; writes are server-side.
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select to authenticated
  using (public.has_workspace_role(workspace_id, array['owner']::public.workspace_role[]));

-- data_deletion_requests: no policies => only the service role can access.

-- ---------------------------------------------------------------------------
-- Grants. Supabase grants everything on public tables to anon/authenticated
-- by default; tighten that so RLS is not the only line of defence.
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.workspaces, public.workspace_members,
  public.social_accounts, public.posts, public.audit_log, public.data_deletion_requests
  from anon, authenticated;

grant select, update (full_name, avatar_url, locale, timezone) on public.profiles to authenticated;
grant select, update (name) on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
-- Column-level grant: encrypted_page_token is deliberately missing.
grant select (id, workspace_id, provider, fb_user_id, page_id, page_name, page_picture_url,
  token_status, token_checked_at, connected_by, created_at, updated_at)
  on public.social_accounts to authenticated;
grant delete on public.social_accounts to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant select on public.audit_log to authenticated;

grant all on public.profiles, public.workspaces, public.workspace_members,
  public.social_accounts, public.posts, public.audit_log, public.data_deletion_requests
  to service_role;

-- ---------------------------------------------------------------------------
-- New user => profile + personal workspace + owner membership
-- ---------------------------------------------------------------------------
create or replace function public.postpilot_handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  display_name text;
  ws_id uuid;
begin
  display_name := nullif(trim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  )), '');
  if display_name is null then
    display_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Post Pilot');
  end if;

  insert into public.profiles (id, full_name, avatar_url)
  values (new.id, display_name, new.raw_user_meta_data ->> 'avatar_url')
  on conflict (id) do nothing;

  if not exists (select 1 from public.workspaces w where w.owner_id = new.id) then
    insert into public.workspaces (name, owner_id)
    values (left(display_name, 120), new.id)
    returning id into ws_id;

    insert into public.workspace_members (workspace_id, user_id, role)
    values (ws_id, new.id, 'owner');
  end if;

  return new;
end $$;

revoke all on function public.postpilot_handle_new_user() from public, anon, authenticated;

drop trigger if exists postpilot_on_auth_user_created on auth.users;
create trigger postpilot_on_auth_user_created
  after insert on auth.users
  for each row execute function public.postpilot_handle_new_user();

-- Backfill: people who already signed up on rupantorsoft.com before this
-- migration ran get their profile + workspace too (idempotent).
insert into public.profiles (id, full_name, avatar_url)
select au.id,
       coalesce(nullif(trim(au.raw_user_meta_data ->> 'full_name'), ''),
                nullif(split_part(coalesce(au.email, ''), '@', 1), ''), 'Post Pilot'),
       au.raw_user_meta_data ->> 'avatar_url'
from auth.users au
on conflict (id) do nothing;

with created as (
  insert into public.workspaces (name, owner_id)
  select left(coalesce(p.full_name, 'Post Pilot'), 120), au.id
  from auth.users au
  join public.profiles p on p.id = au.id
  where not exists (select 1 from public.workspaces w where w.owner_id = au.id)
  returning id, owner_id
)
insert into public.workspace_members (workspace_id, user_id, role)
select id, owner_id, 'owner' from created
on conflict do nothing;
