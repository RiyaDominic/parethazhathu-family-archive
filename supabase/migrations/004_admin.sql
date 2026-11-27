-- Keep auth.users and privileged mutations behind an active super administrator check.
create or replace view public.admin_accounts with (security_barrier = true) as
select p.id, p.member_id, p.status, p.preferred_language, u.email, r.role, p.created_at
from public.profiles p
join auth.users u on u.id = p.id
join public.user_roles r on r.user_id = p.id
where public.is_super_admin();
revoke all on public.admin_accounts from public, anon, authenticated;
grant select on public.admin_accounts to authenticated;

create or replace function public.manage_account(target_user uuid, new_status text, new_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  valid_status public.profiles.status%type;
  valid_role public.user_roles.role%type;
begin
  perform pg_catalog.pg_advisory_xact_lock(762348,2);
  if not coalesce(public.is_super_admin(), false) or auth.uid() is null or target_user = auth.uid() then
    raise exception 'Operation is not permitted' using errcode = '42501';
  end if;
  if new_status is null or new_status not in ('ACTIVE', 'SUSPENDED')
      or new_role is null or new_role not in ('FAMILY_MEMBER', 'FAMILY_ADMIN', 'SUPER_ADMIN') then
    raise exception 'Invalid account change';
  end if;
  if not exists (select from public.profiles p join public.user_roles r on r.user_id = p.id
      where p.id = target_user and p.status <> 'PENDING' for update of p, r) then
    raise exception 'Account unavailable';
  end if;
  if (new_status <> 'ACTIVE' or new_role <> 'SUPER_ADMIN') and not exists (
    select from public.profiles p join public.user_roles r on r.user_id = p.id
    where p.id <> target_user and p.status = 'ACTIVE' and r.role = 'SUPER_ADMIN'
  ) then
    raise exception 'At least one active super administrator is required';
  end if;
  valid_status := new_status;
  valid_role := new_role;
  update public.profiles set status = valid_status where id = target_user and status is distinct from valid_status;
  update public.user_roles set role = valid_role where user_id = target_user and role is distinct from valid_role;
end $$;
revoke all on function public.manage_account(uuid,text,text) from public, anon;
grant execute on function public.manage_account(uuid,text,text) to authenticated;

-- Use one statement snapshot for the official archive export. Exclude auth data,
-- invitation tokens, notification delivery metadata, and object contents.
create or replace function public.export_family_archive()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  archive jsonb;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Operation is not permitted' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'format_version', 1, 'exported_at', now(),
    'family_members', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.family_members r),
    'relationships', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.relationships r),
    'family_branches', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.family_branches r),
    'branch_members', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.branch_members r),
    'family_history', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.family_history r),
    'family_addresses', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.family_addresses r),
    'member_addresses', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.member_addresses r),
    'member_photos', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.member_photos r),
    'family_gallery', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.family_gallery r),
    'family_documents', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.family_documents r),
    'family_events', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.family_events r)
  ) into archive;
  insert into public.audit_logs (actor_id,action,table_name) values (auth.uid(),'EXPORT','family_members');
  return archive;
end $$;
revoke all on function public.export_family_archive() from public, anon;
grant execute on function public.export_family_archive() to authenticated;
