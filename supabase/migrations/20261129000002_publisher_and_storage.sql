-- Post Pilot — publisher RPCs and private media storage.

-- ---------------------------------------------------------------------------
-- claim_due_posts: atomically hands up to p_limit due posts to one cron run.
-- FOR UPDATE SKIP LOCKED means two overlapping runs never claim the same
-- post. Only posts the user explicitly scheduled (status = 'scheduled' with
-- an approval stamp) are eligible: nothing else is ever published.
-- ---------------------------------------------------------------------------
create or replace function public.claim_due_posts(p_limit int default 10, p_max_attempts int default 3)
returns setof public.posts
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with due as (
    select p.id
    from public.posts p
    where p.status = 'scheduled'
      and p.approved_at is not null
      and p.social_account_id is not null
      and p.scheduled_at <= now()
      and (p.next_attempt_at is null or p.next_attempt_at <= now())
      and p.attempts < p_max_attempts
    order by p.scheduled_at, p.id
    limit greatest(p_limit, 0)
    for update of p skip locked
  )
  update public.posts p
     set status = 'publishing',
         attempts = p.attempts + 1,
         next_attempt_at = null
    from due
   where p.id = due.id
  returning p.*;
end $$;

-- A run that crashed mid-publish leaves posts in 'publishing'. We cannot know
-- whether Facebook accepted the post, so we never retry those automatically
-- (that could double-post); we mark them failed and ask the user to check.
create or replace function public.release_stuck_posts(p_older_than interval default interval '10 minutes')
returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.posts
     set status = 'failed',
         last_error = 'পাবলিশ করার সময় সংযোগ বিচ্ছিন্ন হয়েছে। পোস্টটি পেজে গেছে কিনা দেখে নিন, তারপর দরকার হলে আবার শিডিউল করুন।'
   where status = 'publishing' and updated_at < now() - p_older_than;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.claim_due_posts(int, int) from public, anon, authenticated;
revoke all on function public.release_stuck_posts(interval) from public, anon, authenticated;
grant execute on function public.claim_due_posts(int, int) to service_role;
grant execute on function public.release_stuck_posts(interval) to service_role;

-- ---------------------------------------------------------------------------
-- Private bucket for post images: objects live under "<workspace_id>/…".
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.storage_workspace_id(object_name text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return split_part(object_name, '/', 1)::uuid;
exception when others then
  return null;
end $$;

drop policy if exists post_media_select on storage.objects;
create policy post_media_select on storage.objects for select to authenticated
  using (bucket_id = 'post-media' and public.is_workspace_member(public.storage_workspace_id(name)));

drop policy if exists post_media_insert on storage.objects;
create policy post_media_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'post-media'
    and public.has_workspace_role(public.storage_workspace_id(name), array['owner', 'editor']::public.workspace_role[])
  );

drop policy if exists post_media_delete on storage.objects;
create policy post_media_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'post-media'
    and public.has_workspace_role(public.storage_workspace_id(name), array['owner', 'editor']::public.workspace_role[])
  );
