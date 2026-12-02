-- Monthly AI token allowance per user.
-- NULL = the app default (AI_MONTHLY_TOKEN_LIMIT, 100,000 if unset).
-- Users can read their own profile but cannot change this column: their
-- update grant covers only full_name, avatar_url, locale and timezone.
alter table public.profiles
  add column if not exists ai_monthly_token_limit integer
  check (ai_monthly_token_limit is null or ai_monthly_token_limit >= 0);

-- Fast "tokens used by this user this month" lookups.
create index if not exists ai_usage_user_idx on public.ai_usage_events (user_id, created_at desc);
