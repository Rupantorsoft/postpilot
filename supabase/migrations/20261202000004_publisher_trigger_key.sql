-- The publisher runs every minute. Vercel Hobby only allows daily cron jobs,
-- so Supabase (pg_cron + pg_net) calls /api/cron/publish instead.
--
-- The key that call sends is generated here, inside the database, and never
-- leaves the server side: pg_cron reads it to build the request, and the app
-- reads it with the service role to check the request. Users cannot see it.

-- Skipped where they don't exist (the in-memory test database).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end $$;

create table if not exists public.cron_keys (
  name text primary key,
  secret text not null check (char_length(secret) >= 32),
  created_at timestamptz not null default now()
);
alter table public.cron_keys enable row level security;
revoke all on public.cron_keys from anon, authenticated;
grant select on public.cron_keys to service_role;

insert into public.cron_keys (name, secret)
values ('publisher', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

-- The schedule itself names the deployed app's URL, so it is not part of the
-- migration. Run once per environment (see README → "Publisher schedule"):
--
--   select cron.schedule('postpilot-publish', '* * * * *', $$
--     select net.http_get(
--       url := 'https://<app-domain>/api/cron/publish',
--       headers := jsonb_build_object('Authorization', 'Bearer ' || (select secret from public.cron_keys where name = 'publisher')),
--       timeout_milliseconds := 60000
--     )
--   $$);
