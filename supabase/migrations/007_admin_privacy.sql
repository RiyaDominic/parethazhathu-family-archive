-- Permanent erasure is a two-stage workflow: database removal commits first;
-- the private job survives a Storage or Auth outage so a super admin can retry.
create schema if not exists archive_jobs;
revoke all on schema archive_jobs from public,anon,authenticated;
create table if not exists archive_jobs.privacy_removals (
  member_id uuid primary key,
  account_id uuid,
  objects jsonb not null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table archive_jobs.privacy_removals enable row level security;
create table if not exists archive_jobs.suppressed_audit_entries (
  log_id uuid primary key references public.audit_logs(id) on delete cascade
);
alter table archive_jobs.suppressed_audit_entries enable row level security;
revoke all on archive_jobs.privacy_removals,archive_jobs.suppressed_audit_entries from public,anon,authenticated;

create or replace function public.audit_entry_visible(entry uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.is_admin() and not exists(select from archive_jobs.suppressed_audit_entries where log_id=entry)
$$;
revoke all on function public.audit_entry_visible(uuid) from public,anon;
grant execute on function public.audit_entry_visible(uuid) to authenticated;
drop policy if exists archive_removed_data on public.audit_logs;
create policy archive_removed_data on public.audit_logs as restrictive for select to authenticated
using (public.audit_entry_visible(id));

create or replace function public.privacy_removal_preview(target uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare person public.family_members; account uuid; files int; links int; addresses int;
begin
 if not public.is_super_admin() then raise exception 'Access denied' using errcode='42501';end if;
 select * into strict person from public.family_members where id=target and status='LIVING';
 select id into account from public.profiles where member_id=target;
 if account=auth.uid() then raise exception 'Use a different super administrator';end if;
 select count(*) into files from (
   select id from public.member_photos where member_id=target or target=any(tagged_member_ids)
   union all select id from public.family_gallery where member_id=target or target=any(tagged_member_ids)
   union all select id from public.family_documents where member_id=target or target=any(tagged_member_ids)
 ) m;
 select count(*) into links from public.relationships where target in(parent_id,child_id,spouse_a_id,spouse_b_id);
 select count(distinct a.address_id) into addresses from public.member_addresses a
 where a.member_id=target and not exists(select from public.member_addresses b where b.address_id=a.address_id and b.member_id<>target);
 return jsonb_build_object('private_address_count',addresses,'id',target,'name',coalesce(nullif(concat_ws(' ',person.first_name,person.middle_name,person.last_name),''),person.name_ml),
 'media_count',files,'relationship_count',links,'linked_account',account is not null,'version',person.updated_at);
end $$;
revoke all on function public.privacy_removal_preview(uuid) from public,anon;
grant execute on function public.privacy_removal_preview(uuid) to authenticated;

create or replace function public.prepare_privacy_removal(target uuid,confirmation uuid,expected jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare account uuid; batch jsonb; seen_ids uuid[]; private_addresses uuid[];
begin
 perform pg_advisory_xact_lock(762348,2);
 if not public.is_super_admin() or target is null or confirmation is distinct from target then
   raise exception 'Access denied' using errcode='42501';end if;
 if exists(select from archive_jobs.privacy_removals where member_id=target) then return;end if;
 perform 1 from public.family_members where id=target for update;
 -- Serialize media retagging with the count reviewed by the operator.
 lock table public.member_photos,public.family_gallery,public.family_documents,public.relationships,public.member_addresses in share row exclusive mode;
 if expected is distinct from public.privacy_removal_preview(target) then raise exception 'Review current removal details';end if;
 select id into account from public.profiles where member_id=target for update;
 with media as (
   select id,bucket,object_path,thumbnail_path from public.member_photos where member_id=target or target=any(tagged_member_ids)
   union all select id,bucket,object_path,thumbnail_path from public.family_gallery where member_id=target or target=any(tagged_member_ids)
   union all select id,bucket,object_path,thumbnail_path from public.family_documents where member_id=target or target=any(tagged_member_ids)
 )
 select coalesce(jsonb_agg(jsonb_build_object('bucket',bucket,'path',path)), '[]'::jsonb) into batch
 from (select bucket,unnest(array[object_path,thumbnail_path]) path from media) f where path is not null;

 -- Remember the record IDs, since audit UPDATE entries contain only changed fields.
 select array_agg(id) into seen_ids from (
   select target id union select account union
   select id from public.member_photos where member_id=target or target=any(tagged_member_ids) union
   select id from public.family_gallery where member_id=target or target=any(tagged_member_ids) union
   select id from public.family_documents where member_id=target or target=any(tagged_member_ids) union
   select id from public.family_invitations where member_id=target union
   select id from public.update_requests where member_id=target or user_id=account union
   select id from public.family_events where member_id=target union
   select id from public.notifications where subject_member_id=target or user_id=account
 ) s where id is not null;
 insert into archive_jobs.privacy_removals(member_id,account_id,objects) values(target,account,batch);
 delete from public.notifications where subject_member_id=target or user_id=account;
 delete from public.update_requests where member_id=target or user_id=account;
 delete from public.family_invitations where member_id=target;
 delete from public.member_photos where member_id=target or target=any(tagged_member_ids);
 delete from public.family_documents where member_id=target or target=any(tagged_member_ids);
 delete from public.family_gallery where member_id=target or target=any(tagged_member_ids);
 delete from public.family_events where member_id=target;
 delete from public.relationships where target in(parent_id,child_id,spouse_a_id,spouse_b_id);
 delete from public.branch_members where member_id=target;
 -- Shared house records survive. Single-person address records are erased with their links.
 with unlink as (
   delete from public.member_addresses where member_id=target returning address_id
 ) select coalesce(array_agg(unlink.address_id),'{}'::uuid[]) into private_addresses from unlink
 where not exists(select from public.member_addresses other where other.address_id=unlink.address_id and other.member_id<>target);
 seen_ids:=array_cat(seen_ids,private_addresses);
 delete from public.family_addresses a where a.id=any(private_addresses) and not exists(select from public.member_addresses ma where ma.address_id=a.id);
 update public.family_branches set root_member_id=null where root_member_id=target;
 delete from public.profiles where member_id=target;
 delete from public.family_members where id=target;
 -- Keep the audit trail append-only. Personal snapshots become unreadable to all application roles.
 insert into archive_jobs.suppressed_audit_entries(log_id)
 select a.id from public.audit_logs a where a.record_id=any(seen_ids) or a.actor_id=account
 or strpos(coalesce(a.before_data::text,''),target::text)>0 or strpos(coalesce(a.after_data::text,''),target::text)>0
 on conflict do nothing;
 insert into public.audit_logs(actor_id,action,table_name,record_id)
 values(auth.uid(),'PRIVACY_REMOVE','family_members',target);
end $$;
revoke all on function public.prepare_privacy_removal(uuid,uuid,jsonb) from public,anon;
grant execute on function public.prepare_privacy_removal(uuid,uuid,jsonb) to authenticated;

create or replace function public.privacy_cleanup_job(target uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_super_admin() then raise exception 'Access denied' using errcode='42501';end if;
 return (select jsonb_build_object('account_id',account_id,'objects',objects,'complete',finished_at is not null)
 from archive_jobs.privacy_removals where member_id=target);
end $$;
create or replace function public.pending_privacy_removals()
returns table(member_id uuid,created_at timestamptz) language sql stable security definer set search_path='' as $$
 select r.member_id,r.created_at from archive_jobs.privacy_removals r where public.is_super_admin() and r.finished_at is null order by r.created_at
$$;
create or replace function public.finish_privacy_removal(target uuid)
returns void language sql security definer set search_path='' as $$
 update archive_jobs.privacy_removals set objects='[]'::jsonb,account_id=null,finished_at=now()
 where member_id=target and finished_at is null
$$;
revoke all on function public.privacy_cleanup_job(uuid),public.pending_privacy_removals(),public.finish_privacy_removal(uuid) from public,anon,authenticated;
grant execute on function public.privacy_cleanup_job(uuid),public.pending_privacy_removals() to authenticated;
grant execute on function public.finish_privacy_removal(uuid) to service_role;

-- Count originals, generated variants and orphaned objects in the four private buckets.
create or replace function dashboard_stats() returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
  select case when not public.is_admin() then null else jsonb_build_object(
    'total',(select count(*) from family_members where deleted_at is null),
    'living',(select count(*) from family_members where deleted_at is null and status='LIVING'),
    'deceased',(select count(*) from family_members where deleted_at is null and status='DECEASED'),
    'historical',(select count(*) from family_members where deleted_at is null and status='HISTORICAL'),
    'branches',(select count(*) from family_branches),
    'upcoming_birthdays',(select count(*) from upcoming_events() where event_type='BIRTHDAY'),
    'upcoming_memorials',(select count(*) from upcoming_events() where event_type='MEMORIAL'),
    'pending_invitations',(select count(*) from family_invitations where status='PENDING' and expires_at>now()),
    'pending_update_requests',(select count(*) from update_requests where status='PENDING'),
    'failed_deliveries',(select count(*) from notification_deliveries where status in ('FAILED','BOUNCED')),
    'storage_bytes',coalesce((select sum((to_jsonb(o)->'metadata'->>'size')::bigint) from storage.objects o
      where o.bucket_id in ('member-photos','gallery','documents','house')
      and to_jsonb(o)->'metadata'->>'size' ~ '^[0-9]{1,18}$'),0)
  ) end
$$;
