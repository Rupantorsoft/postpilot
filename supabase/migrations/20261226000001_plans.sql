-- Paid plans: more AI tokens, one month at a time, paid through RupantorPay.
-- Changes no existing rows. A payment covers one month and never renews itself.
-- Without RUPANTORPAY_API_KEY in the app nobody can buy, so it can run early.

create table if not exists public.postpilot_plans (
  id text primary key check (id ~ '^[a-z]+$'),
  price_bdt numeric(10, 2) not null check (price_bdt > 0),
  monthly_tokens integer not null check (monthly_tokens > 0),
  is_active boolean not null default true
);
alter table public.postpilot_plans enable row level security;
revoke all on public.postpilot_plans from anon, authenticated;
grant all on public.postpilot_plans to service_role;

-- To change a price later, update the row. Payments keep what they were sold for.
insert into public.postpilot_plans (id, price_bdt, monthly_tokens) values
  ('basic', 299, 500000),
  ('pro',   699, 1500000)
on conflict (id) do nothing;

create table if not exists public.postpilot_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,   -- the record of the money outlives the account
  plan_id text not null references public.postpilot_plans (id),
  amount_bdt numeric(10, 2) not null check (amount_bdt > 0),
  monthly_tokens integer not null check (monthly_tokens > 0),
  -- review: money was paid, but the amount or currency is not what we asked for.
  status text not null default 'pending' check (status in ('pending', 'paid', 'review')),
  transaction_id text unique,                                    -- RupantorPay's; known once the customer returns
  payload jsonb,                                                 -- what RupantorPay's verify endpoint answered
  period_start timestamptz,
  period_end timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'paid') = (period_end is not null))
);
create index if not exists postpilot_payments_user_idx on public.postpilot_payments (user_id, created_at desc);
alter table public.postpilot_payments enable row level security;
revoke all on public.postpilot_payments from anon, authenticated;
grant all on public.postpilot_payments to service_role;

-- Called by the server only, with what RupantorPay reported as COMPLETED. Repeating it changes nothing.
create or replace function public.postpilot_complete_payment(p_payment uuid, p_transaction text, p_amount numeric, p_currency text, p_payload jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_pay public.postpilot_payments%rowtype;
  v_start timestamptz;
begin
  if coalesce(trim(p_transaction), '') = '' then
    raise exception 'transaction_required' using errcode = '22023';
  end if;
  -- Two payments of one person finish one after the other, so their months never overlap by accident.
  perform pg_advisory_xact_lock(hashtextextended('postpilot_pay:' || coalesce(p.user_id, p.id)::text, 0))
    from public.postpilot_payments p where p.id = p_payment;
  select * into v_pay from public.postpilot_payments where id = p_payment for update;
  if not found then
    raise exception 'payment_not_found' using errcode = 'P0002';
  end if;
  if v_pay.status <> 'pending' then return v_pay.status; end if;

  if p_amount is distinct from v_pay.amount_bdt or p_currency is distinct from 'BDT' then
    update public.postpilot_payments set status = 'review', transaction_id = p_transaction, payload = p_payload where id = p_payment;
    return 'review';
  end if;

  -- After the last paid month that is at least as big. A bigger plan starts at once.
  select greatest(now(), max(p.period_end)) into v_start from public.postpilot_payments p
   where p.user_id = v_pay.user_id and p.status = 'paid' and p.monthly_tokens >= v_pay.monthly_tokens;
  update public.postpilot_payments
     set status = 'paid', transaction_id = p_transaction, payload = p_payload,
         period_start = v_start, period_end = v_start + interval '1 month'
   where id = p_payment;
  return 'paid';
end $$;
revoke all on function public.postpilot_complete_payment(uuid, text, numeric, text, jsonb) from public, anon, authenticated;
grant execute on function public.postpilot_complete_payment(uuid, text, numeric, text, jsonb) to service_role;

-- Same as in 20261223000001, plus the payments: the record stays, without the person.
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
  update public.postpilot_payments set user_id = null where user_id = p_user;
end $$;
revoke all on function public.postpilot_delete_data(uuid) from public, anon, authenticated;
grant execute on function public.postpilot_delete_data(uuid) to service_role;

notify pgrst, 'reload schema';
