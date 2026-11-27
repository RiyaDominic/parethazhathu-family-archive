-- Supabase PostgreSQL. Only service processes and trusted database owners may bypass RLS.
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
set search_path=public,extensions;
revoke create on schema public from public, anon, authenticated;


create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  first_name text,middle_name text,last_name text,name_ml text,baptismal_name text,nickname text,house_name text,
  gender text not null default 'UNKNOWN' check(gender in ('FEMALE','MALE','OTHER','UNKNOWN')),
  status text not null default 'HISTORICAL' check(status in ('LIVING','DECEASED','HISTORICAL')),
  is_root_ancestor boolean not null default false,
  birth_date date,birth_date_precision text not null default 'UNKNOWN' check (birth_date_precision in ('EXACT','MONTH','YEAR','CIRCA','UNKNOWN')),birth_year_min int,birth_year_max int,
  death_date date,death_date_precision text not null default 'UNKNOWN' check (death_date_precision in ('EXACT','MONTH','YEAR','CIRCA','UNKNOWN')),death_year_min int,death_year_max int,
  occupation_en text,occupation_ml text,biography_en text,biography_ml text,notes_en text,notes_ml text,
  profile_photo_id uuid,parish text,visibility text not null default 'ALL_MEMBERS' check(visibility in ('ALL_MEMBERS','ADMINS_ONLY')),
  hide_birth_date boolean not null default false,privacy_reviewed boolean not null default false,
  deleted_at timestamptz,
  check(birth_year_min <= birth_year_max),check(death_year_min <= death_year_max),
  check(birth_date_precision='UNKNOWN' or birth_date is not null),
  check(death_date_precision='UNKNOWN' or death_date is not null),
  check(status <> 'LIVING' or (death_date is null and death_year_min is null and death_year_max is null)),
  check(birth_date_precision <> 'EXACT' or death_date_precision <> 'EXACT' or death_date >= birth_date),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.relationships (
  id uuid primary key default gen_random_uuid(),
  relationship_type text not null check(relationship_type in ('PARENT_CHILD','SPOUSE')),
  parent_id uuid references public.family_members(id) on delete restrict,child_id uuid references public.family_members(id) on delete restrict,parent_kind text default 'UNKNOWN' check(parent_kind in ('BIOLOGICAL','ADOPTIVE','STEP','UNKNOWN')),
  spouse_a_id uuid references public.family_members(id) on delete restrict,spouse_b_id uuid references public.family_members(id) on delete restrict,marriage_date date,marriage_date_precision text not null default 'UNKNOWN' check (marriage_date_precision in ('EXACT','MONTH','YEAR','CIRCA','UNKNOWN')),marriage_place text,end_date date,end_reason text check(end_reason in ('DIVORCE','DEATH','ANNULMENT','UNKNOWN')),
  age_override boolean not null default false,
  check ((relationship_type='PARENT_CHILD' and parent_id is not null and child_id is not null and parent_id<>child_id and spouse_a_id is null and spouse_b_id is null and marriage_date is null and end_date is null)
  or (relationship_type='SPOUSE' and spouse_a_id is not null and spouse_b_id is not null and spouse_a_id<spouse_b_id and parent_id is null and child_id is null)),
  check(marriage_date is null or end_date is null or end_date>=marriage_date),
  unique(parent_id,child_id),unique(spouse_a_id,spouse_b_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.family_branches (
  id uuid primary key default gen_random_uuid(),
  root_member_id uuid references public.family_members(id) on delete restrict,title_en text,title_ml text,description_en text,description_ml text,color text default '#173D35' check(color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.branch_members (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.family_branches(id) on delete cascade not null,member_id uuid references public.family_members(id) on delete restrict not null,unique(branch_id,member_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,member_id uuid references public.family_members(id) on delete restrict not null unique,status text not null default 'PENDING' check(status in ('PENDING','ACTIVE','SUSPENDED')),preferred_language text not null default 'en' check(preferred_language in ('en','ml')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.user_roles (
  user_id uuid primary key references profiles(id) on delete cascade,role text not null check(role in ('FAMILY_MEMBER','FAMILY_ADMIN','SUPER_ADMIN')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.family_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,member_id uuid references public.family_members(id) on delete restrict not null,role text not null check(role in ('FAMILY_MEMBER','FAMILY_ADMIN','SUPER_ADMIN')),token_hash text not null unique,expires_at timestamptz not null,status text not null default 'PENDING' check(status in ('PENDING','EXPIRED','ACCEPTED','REVOKED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create unique index if not exists invitations_pending_email on family_invitations(lower(email)) where status='PENDING';
create unique index if not exists invitations_pending_member on family_invitations(member_id) where status='PENDING';

create table if not exists public.member_photos (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.family_members(id) on delete restrict not null,bucket text not null check(bucket in ('member-photos')),
  object_path text not null,thumbnail_path text,mime_type text not null,size_bytes bigint not null check(size_bytes>=0),
  checksum text,caption_en text,caption_ml text,title_en text,title_ml text,description_en text,description_ml text,
  category text,taken_date date,taken_date_precision text not null default 'UNKNOWN' check (taken_date_precision in ('EXACT','MONTH','YEAR','CIRCA','UNKNOWN')),uploaded_by uuid references public.profiles(id) on delete set null,display_order int not null default 0,
  tagged_member_ids uuid[] not null default '{}',visibility text not null default 'ALL_MEMBERS' check(visibility in ('ALL_MEMBERS','ADMINS_ONLY')),deleted_at timestamptz,unique(bucket,object_path),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.family_gallery (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.family_members(id) on delete restrict ,bucket text not null check(bucket in ('gallery','house')),
  object_path text not null,thumbnail_path text,mime_type text not null,size_bytes bigint not null check(size_bytes>=0),
  checksum text,caption_en text,caption_ml text,title_en text,title_ml text,description_en text,description_ml text,
  category text,taken_date date,taken_date_precision text not null default 'UNKNOWN' check (taken_date_precision in ('EXACT','MONTH','YEAR','CIRCA','UNKNOWN')),uploaded_by uuid references public.profiles(id) on delete set null,display_order int not null default 0,
  tagged_member_ids uuid[] not null default '{}',visibility text not null default 'ALL_MEMBERS' check(visibility in ('ALL_MEMBERS','ADMINS_ONLY')),deleted_at timestamptz,unique(bucket,object_path),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.family_documents (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.family_members(id) on delete restrict ,bucket text not null check(bucket in ('documents')),
  object_path text not null,thumbnail_path text,mime_type text not null,size_bytes bigint not null check(size_bytes>=0),
  checksum text,caption_en text,caption_ml text,title_en text,title_ml text,description_en text,description_ml text,
  category text,taken_date date,taken_date_precision text not null default 'UNKNOWN' check (taken_date_precision in ('EXACT','MONTH','YEAR','CIRCA','UNKNOWN')),uploaded_by uuid references public.profiles(id) on delete set null,display_order int not null default 0,
  tagged_member_ids uuid[] not null default '{}',visibility text not null default 'ALL_MEMBERS' check(visibility in ('ALL_MEMBERS','ADMINS_ONLY')),deleted_at timestamptz,unique(bucket,object_path),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

do $$begin if not exists(select 1 from pg_constraint where conname='members_primary_photo') then
alter table family_members add constraint members_primary_photo foreign key (profile_photo_id) references member_photos(id) on delete set null deferrable initially deferred;
end if;end$$;

create table if not exists public.family_settings (
  id uuid primary key default gen_random_uuid(),
  singleton boolean not null default true unique check(singleton),name_en text not null default 'Parethazhathu Family',name_ml text not null default 'പാരേത്താഴത്ത് കുടുംബം',motto_en text,motto_ml text,hero_photo_id uuid references public.family_gallery(id) on delete set null,default_language text not null default 'en' check(default_language in ('en','ml')),feb29_rule text not null default 'FEB28' check(feb29_rule in ('FEB28','MAR01')),hide_living_birth_dates boolean not null default true,contact_email text,sender_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

insert into family_settings(singleton) values(true) on conflict(singleton) do nothing;

create table if not exists public.family_addresses (
  id uuid primary key default gen_random_uuid(),
  house_name text,title_en text,title_ml text,address_line text,district text,state text,country text,postal_code text,latitude numeric check(latitude between -90 and 90),longitude numeric check(longitude between -180 and 180),description_en text,description_ml text,photo_id uuid references public.family_gallery(id) on delete set null,visibility text not null default 'ALL_MEMBERS' check(visibility in ('ALL_MEMBERS','ADMINS_ONLY')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.member_addresses (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.family_members(id) on delete restrict not null,address_id uuid references public.family_addresses(id) on delete restrict not null,start_date date,end_date date,check(start_date<=end_date),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.family_history (
  id uuid primary key default gen_random_uuid(),
  section text not null,title_en text,title_ml text,description_en text,description_ml text,content_en text,content_ml text,display_order int not null default 0,visibility text not null default 'ALL_MEMBERS' check(visibility in ('ALL_MEMBERS','ADMINS_ONLY')),deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.family_events (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.family_members(id) on delete restrict,history_id uuid references public.family_history(id) on delete set null,photo_id uuid references public.family_gallery(id) on delete set null,event_date date,event_date_precision text not null default 'UNKNOWN' check (event_date_precision in ('EXACT','MONTH','YEAR','CIRCA','UNKNOWN')),title_en text,title_ml text,description_en text,description_ml text,visibility text not null default 'ALL_MEMBERS' check(visibility in ('ALL_MEMBERS','ADMINS_ONLY')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.notification_preferences (
  user_id uuid primary key references profiles(id) on delete cascade default auth.uid(),birthday_email boolean not null default true,birthday_web boolean not null default true,memorial_email boolean not null default true,memorial_web boolean not null default true,preferred_language text not null default 'en' check(preferred_language in ('en','ml')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,event_type text not null,subject_member_id uuid references public.family_members(id) on delete restrict,event_year int,title_en text,title_ml text,body_en text,body_ml text,read_at timestamptz,web_enabled boolean not null default true,unique(user_id,event_type,subject_member_id,event_year),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid references public.notifications(id) on delete cascade not null,channel text not null default 'EMAIL' check(channel='EMAIL'),provider_message_id text,status text not null default 'PENDING' check(status in ('PENDING','SENT','FAILED','BOUNCED')),attempts int not null default 0 check(attempts>=0),last_error text,next_retry_at timestamptz,unique(notification_id,channel),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.update_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null default auth.uid(),member_id uuid references public.family_members(id) on delete restrict not null,field text not null,proposed_value jsonb,note text,status text not null default 'PENDING' check(status in ('PENDING','APPROVED','REJECTED')),review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,action text not null,table_name text not null,record_id uuid,before_data jsonb,after_data jsonb,ip inet,user_agent text,created_at timestamptz not null default now()
);

-- Canonical account checks resolve from protected records, independent of JWT metadata.
create or replace function is_active_user() returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.profiles p join public.user_roles r on r.user_id=p.id where p.id=auth.uid() and p.status='ACTIVE'); $$;
create or replace function has_role(target_role text) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.profiles p join public.user_roles r on r.user_id=p.id where p.id=auth.uid() and p.status='ACTIVE' and r.role=target_role); $$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path='' as $$
select public.has_role('SUPER_ADMIN') or public.has_role('FAMILY_ADMIN'); $$;
create or replace function is_super_admin() returns boolean language sql stable security definer set search_path='' as $$select public.has_role('SUPER_ADMIN');$$;
create or replace function member_restricted(m public.family_members) returns boolean language sql stable set search_path='' as $$
select m.status='LIVING' and case when m.birth_date_precision='EXACT' and m.birth_date is not null then
m.birth_date > ((now() at time zone 'Asia/Kolkata')::date - interval '18 years')::date when coalesce(m.birth_year_min,extract(year from m.birth_date)::int)>extract(year from (now() at time zone 'Asia/Kolkata'))::int-18 then true
else not m.privacy_reviewed end;
$$;
create or replace function member_birth_hidden(m public.family_members) returns boolean language sql stable security definer set search_path='' as $$
select public.member_restricted(m) or m.hide_birth_date or (m.status='LIVING' and coalesce((select hide_living_birth_dates from public.family_settings limit 1),true)); $$;
create or replace function member_visible(target uuid) returns boolean language sql stable security definer set search_path='' as $$
select public.is_active_user() and exists(select 1 from public.family_members where id=target and deleted_at is null and (visibility='ALL_MEMBERS' or public.is_admin())); $$;
create or replace function member_details_visible(target uuid) returns boolean language sql stable security definer set search_path='' as $$
select public.member_visible(target) and exists(select 1 from public.family_members m where m.id=target and (public.is_admin() or not public.member_restricted(m))); $$;
create or replace function visible_tags(targets uuid[]) returns boolean language sql stable security definer set search_path='' as $$
select not exists(select 1 from unnest(targets) id where not public.member_details_visible(id)); $$;
create or replace function notification_visible(target uuid,kind text) returns boolean language sql stable security definer set search_path='' as $$
select case when target is null then true else public.member_visible(target) and (public.is_admin() or exists(select 1 from public.family_members m where m.id=target and not public.member_restricted(m) and (kind<>'BIRTHDAY' or not public.member_birth_hidden(m)))) end; $$;


create or replace view member_directory with (security_barrier=true) as select
  m.id,
  m.first_name,
  m.is_root_ancestor,
  (select p.id from member_photos p where p.id=m.profile_photo_id and p.member_id=m.id and p.deleted_at is null
    and (access.admin or (p.visibility='ALL_MEMBERS' and public.visible_tags(p.tagged_member_ids)))) as profile_photo_id,
  case when v.details then m.middle_name end as middle_name,
  case when v.details then m.last_name end as last_name,
  case when v.details then m.name_ml end as name_ml,
  case when v.details then m.baptismal_name end as baptismal_name,
  case when v.details then m.nickname end as nickname,
  case when v.details then m.house_name end as house_name,
  case when v.details then m.status end as status,
  case when v.details then m.gender end as gender,
  case when v.details then m.occupation_en end as occupation_en,
  case when v.details then m.occupation_ml end as occupation_ml,
  case when v.details then m.biography_en end as biography_en,
  case when v.details then m.biography_ml end as biography_ml,
  case when v.details then m.notes_en end as notes_en,
  case when v.details then m.notes_ml end as notes_ml,
  case when v.details then m.parish end as parish,
  case when v.details then m.death_date end as death_date,
  case when v.details then m.death_year_min end as death_year_min,
  case when v.details then m.death_year_max end as death_year_max,
  case when v.birth then m.birth_date end as birth_date,
  case when v.birth then m.birth_year_min end as birth_year_min,
  case when v.birth then m.birth_year_max end as birth_year_max,
  case when v.birth then m.birth_date_precision else 'UNKNOWN' end as birth_date_precision,
  case when v.details then m.death_date_precision else 'UNKNOWN' end as death_date_precision
from family_members m
cross join (select public.is_admin() as admin, coalesce((select hide_living_birth_dates from family_settings limit 1),true) as hide_living offset 0) access
cross join lateral (select access.admin or not public.member_restricted(m) as details offset 0) d
cross join lateral (select d.details, access.admin or (d.details and not m.hide_birth_date and (m.status<>'LIVING' or not access.hide_living)) as birth offset 0) v
where (select public.is_active_user()) and m.deleted_at is null and (m.visibility='ALL_MEMBERS' or access.admin);
create or replace view admin_invitations with (security_barrier=true) as select id,email,member_id,role,expires_at,status,created_by,created_at,updated_at from family_invitations where public.is_admin();


create or replace function address_visible(target uuid) returns boolean language sql stable security definer set search_path='' as $$
select public.is_active_user() and exists(select 1 from public.family_addresses a where a.id=target and (public.is_admin() or a.visibility='ALL_MEMBERS'))
and not exists(select 1 from public.member_addresses ma where ma.address_id=target and not public.member_details_visible(ma.member_id));$$;


create or replace function touch_archive_row() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); new.updated_by=auth.uid(); if tg_op='INSERT' then new.created_by=auth.uid(); else new.created_by=old.created_by;new.created_at=old.created_at; end if;return new;end $$;
create or replace function audit_archive_change() returns trigger language plpgsql security definer set search_path='' as $$
declare a jsonb;b jsonb;keys text[]:=array['token_hash','before_data','after_data','created_at','updated_at','created_by','updated_by'];
begin
if tg_op<>'INSERT' then a=to_jsonb(old)-keys; end if;
if tg_op<>'DELETE' then b=to_jsonb(new)-keys; end if;
insert into public.audit_logs(actor_id,action,table_name,record_id,before_data,after_data)
values(auth.uid(),tg_op,tg_table_name,coalesce(b->>'id',a->>'id',b->>'user_id',a->>'user_id')::uuid,
(select jsonb_object_agg(k,v) from jsonb_each(a) e(k,v) where b->k is distinct from v),
(select jsonb_object_agg(k,v) from jsonb_each(b) e(k,v) where a->k is distinct from v));
return null;end $$;
create or replace function guard_relationship() returns trigger language plpgsql security definer set search_path='' as $$
declare p public.family_members;c public.family_members;
begin
perform pg_advisory_xact_lock(762348,1);
if new.relationship_type='PARENT_CHILD' then
if exists(with recursive reachable(id) as (select new.child_id union select r.child_id from public.relationships r join reachable x on x.id=r.parent_id where r.id<>new.id)
select 1 from reachable where id=new.parent_id) then raise exception 'Parent relationship would create a cycle';end if;
select * into p from public.family_members where id=new.parent_id;
select * into c from public.family_members where id=new.child_id;
if p.birth_date_precision='EXACT' and c.birth_date_precision='EXACT' and p.birth_date>c.birth_date then raise exception 'Parent is younger than child'; end if;
if coalesce(p.birth_year_min,extract(year from p.birth_date)::int)>coalesce(c.birth_year_max,extract(year from c.birth_date)::int) and not new.age_override then raise exception 'Approximate years need review';end if;
end if;
return new;end $$;
drop trigger if exists validate_relationship on relationships;
create trigger validate_relationship before insert or update on relationships for each row execute function guard_relationship();
create or replace function guard_account_change() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid;demoting boolean; own_super boolean;
begin
perform pg_advisory_xact_lock(762348,2);
if tg_table_name='user_roles' then
target=old.user_id;
if tg_op='UPDATE' then
if old.user_id<>new.user_id then raise exception 'Account identifier is immutable';end if;
if old.role<>new.role and target=auth.uid() then raise exception 'Cannot change own role';end if;
demoting=old.role='SUPER_ADMIN' and new.role<>'SUPER_ADMIN';
else demoting=old.role='SUPER_ADMIN';end if;
else
target=old.id;
select exists(select 1 from public.user_roles where user_id=target and role='SUPER_ADMIN') into own_super;
if tg_op='DELETE' then demoting=old.status='ACTIVE' and own_super;
else demoting=old.status='ACTIVE' and new.status<>'ACTIVE' and own_super;end if;
end if;
if demoting and not exists(select 1 from public.user_roles r join public.profiles p on p.id=r.user_id where r.role='SUPER_ADMIN' and p.status='ACTIVE' and p.id<>target) then raise exception 'Last active super administrator is required';end if;
if tg_op='DELETE' then return old;end if;return new;end $$;


drop trigger if exists protect_account on user_roles;create trigger protect_account before update or delete on user_roles for each row execute function guard_account_change();

drop trigger if exists protect_account on profiles;create trigger protect_account before update or delete on profiles for each row execute function guard_account_change();

alter table family_members enable row level security;
revoke all on table family_members from public,anon,authenticated;
grant all on table family_members to service_role;

drop trigger if exists track_changes on family_members;create trigger track_changes before insert or update on family_members for each row execute function touch_archive_row();

drop trigger if exists record_audit on family_members;create trigger record_audit after insert or update or delete on family_members for each row execute function audit_archive_change();

alter table relationships enable row level security;
revoke all on table relationships from public,anon,authenticated;
grant all on table relationships to service_role;

drop trigger if exists track_changes on relationships;create trigger track_changes before insert or update on relationships for each row execute function touch_archive_row();

drop trigger if exists record_audit on relationships;create trigger record_audit after insert or update or delete on relationships for each row execute function audit_archive_change();

alter table family_branches enable row level security;
revoke all on table family_branches from public,anon,authenticated;
grant all on table family_branches to service_role;

drop trigger if exists track_changes on family_branches;create trigger track_changes before insert or update on family_branches for each row execute function touch_archive_row();

drop trigger if exists record_audit on family_branches;create trigger record_audit after insert or update or delete on family_branches for each row execute function audit_archive_change();

alter table branch_members enable row level security;
revoke all on table branch_members from public,anon,authenticated;
grant all on table branch_members to service_role;

drop trigger if exists track_changes on branch_members;create trigger track_changes before insert or update on branch_members for each row execute function touch_archive_row();

drop trigger if exists record_audit on branch_members;create trigger record_audit after insert or update or delete on branch_members for each row execute function audit_archive_change();

alter table profiles enable row level security;
revoke all on table profiles from public,anon,authenticated;
grant all on table profiles to service_role;

drop trigger if exists track_changes on profiles;create trigger track_changes before insert or update on profiles for each row execute function touch_archive_row();

drop trigger if exists record_audit on profiles;create trigger record_audit after insert or update or delete on profiles for each row execute function audit_archive_change();

alter table user_roles enable row level security;
revoke all on table user_roles from public,anon,authenticated;
grant all on table user_roles to service_role;

drop trigger if exists track_changes on user_roles;create trigger track_changes before insert or update on user_roles for each row execute function touch_archive_row();

drop trigger if exists record_audit on user_roles;create trigger record_audit after insert or update or delete on user_roles for each row execute function audit_archive_change();

alter table family_invitations enable row level security;
revoke all on table family_invitations from public,anon,authenticated;
grant all on table family_invitations to service_role;

drop trigger if exists track_changes on family_invitations;create trigger track_changes before insert or update on family_invitations for each row execute function touch_archive_row();

drop trigger if exists record_audit on family_invitations;create trigger record_audit after insert or update or delete on family_invitations for each row execute function audit_archive_change();

alter table member_photos enable row level security;
revoke all on table member_photos from public,anon,authenticated;
grant all on table member_photos to service_role;

drop trigger if exists track_changes on member_photos;create trigger track_changes before insert or update on member_photos for each row execute function touch_archive_row();

drop trigger if exists record_audit on member_photos;create trigger record_audit after insert or update or delete on member_photos for each row execute function audit_archive_change();

alter table family_gallery enable row level security;
revoke all on table family_gallery from public,anon,authenticated;
grant all on table family_gallery to service_role;

drop trigger if exists track_changes on family_gallery;create trigger track_changes before insert or update on family_gallery for each row execute function touch_archive_row();

drop trigger if exists record_audit on family_gallery;create trigger record_audit after insert or update or delete on family_gallery for each row execute function audit_archive_change();

alter table family_documents enable row level security;
revoke all on table family_documents from public,anon,authenticated;
grant all on table family_documents to service_role;

drop trigger if exists track_changes on family_documents;create trigger track_changes before insert or update on family_documents for each row execute function touch_archive_row();

drop trigger if exists record_audit on family_documents;create trigger record_audit after insert or update or delete on family_documents for each row execute function audit_archive_change();

alter table family_settings enable row level security;
revoke all on table family_settings from public,anon,authenticated;
grant all on table family_settings to service_role;

drop trigger if exists track_changes on family_settings;create trigger track_changes before insert or update on family_settings for each row execute function touch_archive_row();

drop trigger if exists record_audit on family_settings;create trigger record_audit after insert or update or delete on family_settings for each row execute function audit_archive_change();

alter table family_addresses enable row level security;
revoke all on table family_addresses from public,anon,authenticated;
grant all on table family_addresses to service_role;

drop trigger if exists track_changes on family_addresses;create trigger track_changes before insert or update on family_addresses for each row execute function touch_archive_row();

drop trigger if exists record_audit on family_addresses;create trigger record_audit after insert or update or delete on family_addresses for each row execute function audit_archive_change();

alter table member_addresses enable row level security;
revoke all on table member_addresses from public,anon,authenticated;
grant all on table member_addresses to service_role;

drop trigger if exists track_changes on member_addresses;create trigger track_changes before insert or update on member_addresses for each row execute function touch_archive_row();

drop trigger if exists record_audit on member_addresses;create trigger record_audit after insert or update or delete on member_addresses for each row execute function audit_archive_change();

alter table family_history enable row level security;
revoke all on table family_history from public,anon,authenticated;
grant all on table family_history to service_role;

drop trigger if exists track_changes on family_history;create trigger track_changes before insert or update on family_history for each row execute function touch_archive_row();

drop trigger if exists record_audit on family_history;create trigger record_audit after insert or update or delete on family_history for each row execute function audit_archive_change();

alter table family_events enable row level security;
revoke all on table family_events from public,anon,authenticated;
grant all on table family_events to service_role;

drop trigger if exists track_changes on family_events;create trigger track_changes before insert or update on family_events for each row execute function touch_archive_row();

drop trigger if exists record_audit on family_events;create trigger record_audit after insert or update or delete on family_events for each row execute function audit_archive_change();

alter table notification_preferences enable row level security;
revoke all on table notification_preferences from public,anon,authenticated;
grant all on table notification_preferences to service_role;

drop trigger if exists track_changes on notification_preferences;create trigger track_changes before insert or update on notification_preferences for each row execute function touch_archive_row();

alter table notifications enable row level security;
revoke all on table notifications from public,anon,authenticated;
grant all on table notifications to service_role;

drop trigger if exists track_changes on notifications;create trigger track_changes before insert or update on notifications for each row execute function touch_archive_row();

alter table notification_deliveries enable row level security;
revoke all on table notification_deliveries from public,anon,authenticated;
grant all on table notification_deliveries to service_role;

drop trigger if exists track_changes on notification_deliveries;create trigger track_changes before insert or update on notification_deliveries for each row execute function touch_archive_row();

alter table update_requests enable row level security;
revoke all on table update_requests from public,anon,authenticated;
grant all on table update_requests to service_role;

drop trigger if exists track_changes on update_requests;create trigger track_changes before insert or update on update_requests for each row execute function touch_archive_row();

drop trigger if exists record_audit on update_requests;create trigger record_audit after insert or update or delete on update_requests for each row execute function audit_archive_change();

alter table audit_logs enable row level security;
revoke all on table audit_logs from public,anon,authenticated;
grant all on table audit_logs to service_role;

grant select on family_members to authenticated;

drop policy if exists archive_read on family_members;create policy archive_read on family_members for select to authenticated using (is_admin());

grant insert,update on family_members to authenticated;

drop policy if exists archive_insert on family_members;create policy archive_insert on family_members for insert to authenticated with check (is_admin());

drop policy if exists archive_update on family_members;create policy archive_update on family_members for update to authenticated using (is_admin()) with check (is_admin());

grant select on relationships to authenticated;

drop policy if exists archive_read on relationships;create policy archive_read on relationships for select to authenticated using (is_admin() or (relationship_type='PARENT_CHILD' and member_visible(parent_id) and member_visible(child_id)) or (relationship_type='SPOUSE' and member_details_visible(spouse_a_id) and member_details_visible(spouse_b_id)));

grant insert,update,delete on relationships to authenticated;

drop policy if exists archive_insert on relationships;create policy archive_insert on relationships for insert to authenticated with check (is_admin());

drop policy if exists archive_update on relationships;create policy archive_update on relationships for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists archive_delete on relationships;create policy archive_delete on relationships for delete to authenticated using (is_admin());

grant select on family_branches to authenticated;

drop policy if exists archive_read on family_branches;create policy archive_read on family_branches for select to authenticated using (is_admin() or (is_active_user() and (root_member_id is null or member_visible(root_member_id))));

grant insert,update,delete on family_branches to authenticated;

drop policy if exists archive_insert on family_branches;create policy archive_insert on family_branches for insert to authenticated with check (is_admin());

drop policy if exists archive_update on family_branches;create policy archive_update on family_branches for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists archive_delete on family_branches;create policy archive_delete on family_branches for delete to authenticated using (is_admin());

grant select on branch_members to authenticated;

drop policy if exists archive_read on branch_members;create policy archive_read on branch_members for select to authenticated using (is_admin() or (member_visible(member_id) and exists(select 1 from family_branches b where b.id=branch_id)));

grant insert,update,delete on branch_members to authenticated;

drop policy if exists archive_insert on branch_members;create policy archive_insert on branch_members for insert to authenticated with check (is_admin());

drop policy if exists archive_update on branch_members;create policy archive_update on branch_members for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists archive_delete on branch_members;create policy archive_delete on branch_members for delete to authenticated using (is_admin());

grant select on profiles to authenticated;

drop policy if exists archive_read on profiles;create policy archive_read on profiles for select to authenticated using (is_admin() or (id=auth.uid() and is_active_user()));

grant select on user_roles to authenticated;

drop policy if exists archive_read on user_roles;create policy archive_read on user_roles for select to authenticated using (is_admin() or (user_id=auth.uid() and is_active_user()));

grant select on family_settings to authenticated;

drop policy if exists archive_read on family_settings;create policy archive_read on family_settings for select to authenticated using (is_active_user());

grant update on family_settings to authenticated;

drop policy if exists archive_update on family_settings;create policy archive_update on family_settings for update to authenticated using (is_super_admin()) with check (is_super_admin());

grant select on family_addresses to authenticated;

drop policy if exists archive_read on family_addresses;create policy archive_read on family_addresses for select to authenticated using (is_admin() or (is_active_user() and visibility='ALL_MEMBERS' and address_visible(id)));

grant select on member_addresses to authenticated;

drop policy if exists archive_read on member_addresses;create policy archive_read on member_addresses for select to authenticated using (is_admin() or (member_details_visible(member_id) and exists(select 1 from family_addresses a where a.id=address_id)));

grant insert,update,delete on member_addresses to authenticated;

drop policy if exists archive_insert on member_addresses;create policy archive_insert on member_addresses for insert to authenticated with check (is_admin());

drop policy if exists archive_update on member_addresses;create policy archive_update on member_addresses for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists archive_delete on member_addresses;create policy archive_delete on member_addresses for delete to authenticated using (is_admin());

grant insert,update,delete on family_addresses to authenticated;

drop policy if exists archive_insert on family_addresses;create policy archive_insert on family_addresses for insert to authenticated with check (is_admin());

drop policy if exists archive_update on family_addresses;create policy archive_update on family_addresses for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists archive_delete on family_addresses;create policy archive_delete on family_addresses for delete to authenticated using (is_admin());

grant select on member_photos to authenticated;

drop policy if exists archive_read on member_photos;create policy archive_read on member_photos for select to authenticated using (is_admin() or (is_active_user() and visibility='ALL_MEMBERS' and deleted_at is null and (member_details_visible(member_id) and visible_tags(tagged_member_ids))));

grant update(caption_en,caption_ml,title_en,title_ml,description_en,description_ml,display_order,category,taken_date,taken_date_precision,tagged_member_ids,visibility,deleted_at) on member_photos to authenticated;

drop policy if exists archive_update on member_photos;create policy archive_update on member_photos for update to authenticated using (is_admin()) with check (is_admin());

grant select on family_gallery to authenticated;

drop policy if exists archive_read on family_gallery;create policy archive_read on family_gallery for select to authenticated using (is_admin() or (is_active_user() and visibility='ALL_MEMBERS' and deleted_at is null and (member_id is null or member_details_visible(member_id)) and visible_tags(tagged_member_ids)));

grant update(caption_en,caption_ml,title_en,title_ml,description_en,description_ml,display_order,category,taken_date,taken_date_precision,tagged_member_ids,visibility,deleted_at) on family_gallery to authenticated;

drop policy if exists archive_update on family_gallery;create policy archive_update on family_gallery for update to authenticated using (is_admin()) with check (is_admin());

grant select on family_documents to authenticated;

drop policy if exists archive_read on family_documents;create policy archive_read on family_documents for select to authenticated using (is_admin() or (is_active_user() and visibility='ALL_MEMBERS' and deleted_at is null and (member_id is null or member_details_visible(member_id)) and visible_tags(tagged_member_ids)));

grant update(caption_en,caption_ml,title_en,title_ml,description_en,description_ml,display_order,category,taken_date,taken_date_precision,tagged_member_ids,visibility,deleted_at) on family_documents to authenticated;

drop policy if exists archive_update on family_documents;create policy archive_update on family_documents for update to authenticated using (is_admin()) with check (is_admin());

grant select on family_history to authenticated;

drop policy if exists archive_read on family_history;create policy archive_read on family_history for select to authenticated using (is_admin() or (is_active_user() and visibility='ALL_MEMBERS' and deleted_at is null));

grant insert,update on family_history to authenticated;

drop policy if exists archive_insert on family_history;create policy archive_insert on family_history for insert to authenticated with check (is_admin());

drop policy if exists archive_update on family_history;create policy archive_update on family_history for update to authenticated using (is_admin()) with check (is_admin());

grant select on family_events to authenticated;

drop policy if exists archive_read on family_events;create policy archive_read on family_events for select to authenticated using (is_admin() or (is_active_user() and visibility='ALL_MEMBERS' and (member_id is null or member_details_visible(member_id)) and (history_id is null or exists(select 1 from family_history h where h.id=history_id)) and (photo_id is null or exists(select 1 from family_gallery g where g.id=photo_id))));

grant insert,update,delete on family_events to authenticated;

drop policy if exists archive_insert on family_events;create policy archive_insert on family_events for insert to authenticated with check (is_admin());

drop policy if exists archive_update on family_events;create policy archive_update on family_events for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists archive_delete on family_events;create policy archive_delete on family_events for delete to authenticated using (is_admin());

grant select on notification_preferences to authenticated;

drop policy if exists archive_read on notification_preferences;create policy archive_read on notification_preferences for select to authenticated using (is_active_user() and auth.uid()=user_id);

grant insert,update on notification_preferences to authenticated;

drop policy if exists archive_insert on notification_preferences;create policy archive_insert on notification_preferences for insert to authenticated with check (is_active_user() and auth.uid()=user_id);

drop policy if exists archive_update on notification_preferences;create policy archive_update on notification_preferences for update to authenticated using (is_active_user() and auth.uid()=user_id) with check (is_active_user() and auth.uid()=user_id);

grant select on notifications to authenticated;

drop policy if exists archive_read on notifications;create policy archive_read on notifications for select to authenticated using (is_active_user() and auth.uid()=user_id and web_enabled and notification_visible(subject_member_id,event_type));

grant select on notification_deliveries to authenticated;

drop policy if exists archive_read on notification_deliveries;create policy archive_read on notification_deliveries for select to authenticated using (is_admin());

grant select on update_requests to authenticated;

drop policy if exists archive_read on update_requests;create policy archive_read on update_requests for select to authenticated using (is_admin() or (is_active_user() and user_id=auth.uid()));

grant insert(member_id,field,proposed_value,note,user_id) on update_requests to authenticated;

drop policy if exists submit_correction on update_requests;create policy submit_correction on update_requests for insert to authenticated with check (is_active_user() and user_id=auth.uid() and member_visible(member_id) and status='PENDING' and review_note is null);

grant select on audit_logs to authenticated;

drop policy if exists archive_read on audit_logs;create policy archive_read on audit_logs for select to authenticated using (is_admin());

revoke all on member_directory,admin_invitations from public,anon,authenticated;grant select on member_directory,admin_invitations to authenticated,service_role;
-- Every FK has a supporting btree index (including audit attribution).
do $$ declare f record;begin
for f in select cl.relname tbl,a.attname col from pg_constraint c join pg_class cl on cl.oid=c.conrelid join pg_attribute a on a.attrelid=cl.oid and a.attnum=c.conkey[1] where c.contype='f' and cl.relnamespace='public'::regnamespace loop
execute format('create index if not exists %I on public.%I(%I)',f.tbl||'_'||f.col||'_fk',f.tbl,f.col);end loop;end $$;
create or replace function normalize_name(value text) returns text language sql immutable strict set search_path='' as $$
select lower(translate(normalize(value,NFC),U&'\200C\200D','')); $$;
create index if not exists family_members_search_gin on family_members using gin(normalize_name(coalesce(first_name,'')||' '||coalesce(middle_name,'')||' '||coalesce(last_name,'')||' '||coalesce(name_ml,'')) gin_trgm_ops);
create index if not exists family_birth_month_day on family_members((extract(month from birth_date)),(extract(day from birth_date))) where birth_date_precision='EXACT' and deleted_at is null;
create index if not exists family_death_month_day on family_members((extract(month from death_date)),(extract(day from death_date))) where death_date_precision='EXACT' and deleted_at is null;
create index if not exists delivery_retry_queue on notification_deliveries(next_retry_at) where status in ('PENDING','FAILED');


-- Graph queries operate on the same projection used for member pages.
create or replace function get_tree_roots() returns setof member_directory
language sql stable security invoker set search_path=public,pg_temp as $$
  select m.* from member_directory m where m.is_root_ancestor
    and not exists(select 1 from relationships r where r.child_id=m.id)
  order by m.first_name nulls last,m.id
$$;

create or replace function get_descendants(member_id uuid,depth int default 3)
returns setof member_directory language sql stable security invoker set search_path=public,pg_temp as $$
  with recursive walk(id,level) as (
    select m.id,0 from member_directory m where m.id=$1
    union
    select r.child_id,w.level+1 from walk w join relationships r on r.parent_id=w.id
      where w.level<least(greatest($2,0),32)
  )
  select m.* from member_directory m join (select distinct id from walk where level>0) w on w.id=m.id
$$;

create or replace function get_ancestors(member_id uuid) returns setof member_directory
language sql stable security invoker set search_path=public,pg_temp as $$
  with recursive walk(id) as (
    select m.id from member_directory m where m.id=$1
    union
    select r.parent_id from walk w join relationships r on r.child_id=w.id
  ) select m.* from member_directory m join walk w on w.id=m.id where m.id<>$1
$$;

create or replace function get_branch_tree(branch_id uuid) returns setof member_directory
language sql stable security invoker set search_path=public,pg_temp as $$
  with recursive seeds(id) as (
    select root_member_id from family_branches where id=$1 union
    select b.member_id from branch_members b where b.branch_id=$1
  ), walk(id) as (
    select m.id from member_directory m join seeds s on s.id=m.id union
    select r.child_id from walk w join relationships r on r.parent_id=w.id
  ) select m.* from member_directory m join walk w on w.id=m.id
$$;

-- A generation map needs the whole visible graph. Build its allowed member IDs once;
-- this avoids checking the viewer's account repeatedly for each endpoint in each level.
create or replace function get_member_generation_map() returns table(member_id uuid,generation int)
language sql stable security definer set search_path='' as $$
  with recursive members as materialized (
    select m.id,m.is_root_ancestor from public.family_members m
    where (select public.is_active_user()) and m.deleted_at is null
    and (m.visibility='ALL_MEMBERS' or (select public.is_admin()))
  ), edges as materialized (
    select r.parent_id,r.child_id from public.relationships r
    join members p on p.id=r.parent_id join members c on c.id=r.child_id
    where r.relationship_type='PARENT_CHILD'
  ), gens(id,n) as (
    select m.id,1 from members m where m.is_root_ancestor
    and not exists(select 1 from edges e where e.child_id=m.id)
    union
    select e.child_id,g.n+1 from gens g join edges e on e.parent_id=g.id
  ) select g.id,max(g.n) from gens g group by g.id
$$;

create or replace function upcoming_events(start_date date default (now() at time zone 'Asia/Kolkata')::date,days int default 30)
returns table(member_id uuid,event_type text,event_date date,display_name text,name_ml text)
language sql stable security invoker set search_path=public,pg_temp as $$
  with dates as (select $1+i as dt from generate_series(0,least(greatest($2,0),366)) i),
  candidates as (
    select m.id,m.first_name,m.middle_name,m.last_name,m.name_ml,
    case when m.status='LIVING' then 'BIRTHDAY' else 'MEMORIAL' end kind,
    case when m.status='LIVING' then m.birth_date else m.death_date end src
    from member_directory m where
    (m.status='LIVING' and m.birth_date_precision='EXACT') or
    (m.status in ('DECEASED','HISTORICAL') and m.death_date_precision='EXACT')
  )
  select c.id,c.kind,d.dt,nullif(trim(concat_ws(' ',c.first_name,c.middle_name,c.last_name)),''),c.name_ml
  from candidates c join dates d on (
    to_char(c.src,'MMDD')=to_char(d.dt,'MMDD') or
    (to_char(c.src,'MMDD')='0229' and
     extract(day from (make_date(extract(year from d.dt)::int,3,1)-1))=28 and
     to_char(d.dt,'MMDD')=case (select feb29_rule from family_settings limit 1) when 'MAR01' then '0301' else '0228' end)
  ) order by d.dt,c.id
$$;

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
    'storage_bytes',coalesce((select sum(size_bytes) from (select size_bytes from member_photos union all select size_bytes from family_gallery union all select size_bytes from family_documents) a),0)
  ) end
$$;

create or replace function mark_notification_read(notification_id uuid) returns void
language sql volatile security definer set search_path='' as $$
  update public.notifications set read_at=coalesce(read_at,now()) where id=$1 and user_id=auth.uid()
    and public.is_active_user() and web_enabled and public.notification_visible(subject_member_id,event_type);
$$;

-- Non-active accounts can learn only their own access state to render the sign-in message.
create or replace function my_account_status() returns text language sql stable security definer set search_path='' as $$
  select p.status from public.profiles p where p.id=auth.uid();
$$;
create or replace function set_preferred_language(language_code text) returns void language plpgsql security definer set search_path='' as $$
begin
  if language_code not in ('en','ml') or language_code is null or not public.is_active_user() then raise exception 'Invalid account or language';end if;
  update public.profiles set preferred_language=language_code where id=auth.uid();
  insert into public.notification_preferences(user_id,preferred_language) values(auth.uid(),language_code)
  on conflict(user_id) do update set preferred_language=excluded.preferred_language;
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('member-photos','member-photos',false,10485760,array['image/jpeg','image/png','image/webp']),
('gallery','gallery',false,10485760,array['image/jpeg','image/png','image/webp']),
('house','house',false,10485760,array['image/jpeg','image/png','image/webp']),
('documents','documents',false,26214400,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

-- Deny direct bucket access even if another application's permissive policies exist.
drop policy if exists archive_buckets_private on storage.objects;
create policy archive_buckets_private on storage.objects as restrictive for all to anon,authenticated
using (bucket_id not in ('member-photos','gallery','house','documents'))
with check (bucket_id not in ('member-photos','gallery','house','documents'));

do $$
declare f record; names text[]:=array['is_active_user','has_role','is_admin','is_super_admin','member_restricted','member_birth_hidden',
'member_visible','member_details_visible','visible_tags','notification_visible','address_visible','touch_archive_row','audit_archive_change',
'guard_relationship','guard_account_change','normalize_name','get_tree_roots','get_descendants','get_ancestors','get_branch_tree',
'get_member_generation_map','upcoming_events','dashboard_stats','mark_notification_read','my_account_status','set_preferred_language'];
begin
  for f in select p.oid::regprocedure as sig,p.prorettype='trigger'::regtype as trig from pg_proc p
    where p.pronamespace='public'::regnamespace and p.proname=any(names) loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if not f.trig then execute format('grant execute on function %s to authenticated,service_role',f.sig);end if;
  end loop;
end $$;

grant usage on schema extensions to authenticated,service_role;

-- Restricted portraits expose file location to the signing service without leaking
-- captions, taken dates, uploader identities or linked documents to directory users.
create or replace function authorized_primary_photo(photo_id uuid)
returns table(bucket text,object_path text,thumbnail_path text)
language sql stable security definer set search_path='' as $$
 select p.bucket,p.object_path,p.thumbnail_path from public.member_photos p
 join public.member_directory m on m.profile_photo_id=p.id and m.id=p.member_id
 where p.id=$1 and p.deleted_at is null
$$;
revoke all on function authorized_primary_photo(uuid) from public,anon,authenticated;
grant execute on function authorized_primary_photo(uuid) to authenticated,service_role;

revoke execute on function member_birth_hidden(public.family_members) from authenticated;

-- Editing a birth date must preserve the same chronology required when adding edges.
create or replace function guard_member_chronology() returns trigger language plpgsql security definer set search_path='' as $$
declare impossible boolean;
begin
  perform pg_advisory_xact_lock(762348,1);
  select exists (
    select 1 from public.relationships r join public.family_members c on c.id=r.child_id
    where r.parent_id=new.id and (
      (new.birth_date_precision='EXACT' and c.birth_date_precision='EXACT' and new.birth_date>c.birth_date)
      or (not r.age_override and coalesce(new.birth_year_min,extract(year from new.birth_date)::int)>coalesce(c.birth_year_max,extract(year from c.birth_date)::int)))
    union all
    select 1 from public.relationships r join public.family_members p on p.id=r.parent_id
    where r.child_id=new.id and (
      (p.birth_date_precision='EXACT' and new.birth_date_precision='EXACT' and p.birth_date>new.birth_date)
      or (not r.age_override and coalesce(p.birth_year_min,extract(year from p.birth_date)::int)>coalesce(new.birth_year_max,extract(year from new.birth_date)::int)))
  ) into impossible;
  if impossible then raise exception 'Birth date conflicts with recorded parents or children';end if;
  return new;
end $$;
revoke all on function guard_member_chronology() from public,anon,authenticated;
drop trigger if exists validate_member_chronology on family_members;
create trigger validate_member_chronology before update of birth_date,birth_year_min,birth_year_max,birth_date_precision on family_members
for each row execute function guard_member_chronology();
