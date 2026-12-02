-- 1) Audit actions for creating and deleting workspaces. "workspace.create"
--    was already written by the app but rejected by the old check.
do $$
declare c text;
begin
  -- Drop the old action check whatever it is called.
  for c in select conname from pg_constraint
           where conrelid = 'public.audit_log'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%action%'
  loop
    execute format('alter table public.audit_log drop constraint %I', c);
  end loop;
end $$;
alter table public.audit_log add constraint audit_log_action_check check (action in (
  'page.connect', 'page.disconnect', 'page.token_expired',
  'post.publish', 'post.publish_failed', 'post.delete',
  'account.delete', 'meta.deauthorize', 'meta.data_deletion',
  'workspace.create', 'workspace.delete'
));

-- 2) Profile photos. Public bucket so <img> works without signed URLs;
--    objects live under "<user_id>/…". Only the server (service role)
--    writes, after checking the signed-in user, so no user write policies.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
