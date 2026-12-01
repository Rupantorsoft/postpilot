-- AI usage metering: one row per AI request (studio chat today).
-- Written only by the server (service role); members can read their
-- workspace's rows for the usage card on the overview.

create table if not exists public.ai_usage_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  feature text not null default 'studio_chat' check (char_length(feature) <= 40),
  provider text not null check (char_length(provider) <= 40),
  model text not null check (char_length(model) <= 80),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  thinking_tokens integer not null default 0 check (thinking_tokens >= 0),
  total_tokens integer not null default 0 check (total_tokens >= 0),
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_workspace_idx on public.ai_usage_events (workspace_id, created_at desc);

alter table public.ai_usage_events enable row level security;

drop policy if exists ai_usage_select on public.ai_usage_events;
create policy ai_usage_select on public.ai_usage_events for select to authenticated
  using (public.is_workspace_member(workspace_id));

revoke all on public.ai_usage_events from anon, authenticated;
grant select on public.ai_usage_events to authenticated;
grant all on public.ai_usage_events to service_role;
