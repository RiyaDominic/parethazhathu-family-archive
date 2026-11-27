-- Transactional TAP assertions. Execute with supabase test db.
begin;
select '1..34';

create or replace function pg_temp.assert_archive(n int, passed boolean, explanation text)
returns text language plpgsql as $$
begin
  if passed is not true then raise exception 'Assertion % failed: %',n,explanation; end if;
  return 'ok '||n||' - '||explanation;
end $$;

create or replace function pg_temp.denied(statement text) returns boolean language plpgsql security invoker as $$
begin execute statement;return false;
exception when insufficient_privilege or check_violation or unique_violation or raise_exception then return true;
end $$;

insert into auth.users(id,email) values
('11111111-1111-4000-8000-000000000001','test-super@example.invalid'),
('11111111-1111-4000-8000-000000000002','test-member@example.invalid'),
('11111111-1111-4000-8000-000000000003','test-suspended@example.invalid');
insert into public.family_members(id,first_name,last_name,status,is_root_ancestor,visibility,birth_date,birth_date_precision) values
('22222222-2222-4000-8000-000000000001','Test A','Adult','LIVING',true,'ALL_MEMBERS','1972-02-29','EXACT'),
('22222222-2222-4000-8000-000000000002','Test B','Private','LIVING',false,'ALL_MEMBERS',null,'UNKNOWN'),
('22222222-2222-4000-8000-000000000003','Test C','Private','LIVING',false,'ADMINS_ONLY',null,'UNKNOWN');
insert into public.profiles(id,member_id,status) values
('11111111-1111-4000-8000-000000000001','22222222-2222-4000-8000-000000000001','ACTIVE'),
('11111111-1111-4000-8000-000000000002','22222222-2222-4000-8000-000000000002','ACTIVE'),
('11111111-1111-4000-8000-000000000003','22222222-2222-4000-8000-000000000003','SUSPENDED');
insert into public.user_roles(user_id,role) values
('11111111-1111-4000-8000-000000000001','SUPER_ADMIN'),
('11111111-1111-4000-8000-000000000002','FAMILY_MEMBER'),
('11111111-1111-4000-8000-000000000003','FAMILY_MEMBER');
insert into public.relationships(parent_id,child_id,relationship_type) values
('22222222-2222-4000-8000-000000000001','22222222-2222-4000-8000-000000000002','PARENT_CHILD'),
('22222222-2222-4000-8000-000000000001','22222222-2222-4000-8000-000000000003','PARENT_CHILD');
insert into public.notifications(user_id,event_type,subject_member_id,event_year) values
('11111111-1111-4000-8000-000000000002','BIRTHDAY','22222222-2222-4000-8000-000000000001',2030);

insert into public.member_photos(id,member_id,bucket,object_path,mime_type,size_bytes,caption_en)
values('33333333-3333-4000-8000-000000000001','22222222-2222-4000-8000-000000000002','member-photos','opaque-portrait','image/webp',100,'Restricted family name');
update public.family_members set profile_photo_id='33333333-3333-4000-8000-000000000001' where id='22222222-2222-4000-8000-000000000002';
insert into public.family_documents(id,bucket,object_path,mime_type,size_bytes,tagged_member_ids)
values('33333333-3333-4000-8000-000000000002','documents','opaque-document','application/pdf',100,array['22222222-2222-4000-8000-000000000002'::uuid]);
insert into public.family_addresses(id,address_line) values('33333333-3333-4000-8000-000000000003','Private member address');
insert into public.member_addresses(member_id,address_id) values('22222222-2222-4000-8000-000000000002','33333333-3333-4000-8000-000000000003');
-- Simulate another application's permissive storage policy to verify isolation.
grant usage on schema storage to authenticated;
grant select on storage.objects to authenticated;
insert into storage.objects(id,bucket_id,name) values('33333333-3333-4000-8000-000000000004','member-photos','opaque-portrait');
create policy test_other_app_open_read on storage.objects for select to authenticated using(true);

set local role anon;
select pg_temp.assert_archive(1,pg_temp.denied('select * from public.member_directory'),'anonymous directory denied');
reset role;
set local role authenticated;
set local "request.jwt.claim.sub"='11111111-1111-4000-8000-000000000003';
select pg_temp.assert_archive(2,not exists(select 1 from public.member_directory),'suspended directory empty');
select pg_temp.assert_archive(3,not exists(select 1 from public.relationships),'suspended edges empty');
set local "request.jwt.claim.sub"='11111111-1111-4000-8000-000000000002';
select pg_temp.assert_archive(4,not exists(select 1 from public.family_members),'raw records inaccessible');
select pg_temp.assert_archive(5,(select count(*)=2 from public.member_directory where id::text like '22222222-%'),'hidden record excluded');
select pg_temp.assert_archive(6,(select last_name is null and status is null from public.member_directory where first_name='Test B'),'unknown age restricts record');
select pg_temp.assert_archive(7,not exists(select 1 from public.member_directory where birth_date is not null and first_name='Test A'),'hidden dates redacted');
select pg_temp.assert_archive(8,not exists(select 1 from public.upcoming_events('2030-02-28',0) where member_id='22222222-2222-4000-8000-000000000001'),'hidden birthday excluded from calendar');
select pg_temp.assert_archive(9,not exists(select 1 from public.notifications where event_year=2030),'hidden birthday excluded from historical notifications');
select pg_temp.assert_archive(10,pg_temp.denied($q$insert into public.family_members(first_name) values('Forbidden')$q$),'member cannot add people');
select pg_temp.assert_archive(11,pg_temp.denied($q$update public.user_roles set role='SUPER_ADMIN' where user_id=auth.uid()$q$),'member cannot grant a role');
select pg_temp.assert_archive(12,pg_temp.denied('select token_hash from public.family_invitations'),'invitation tokens inaccessible');
select pg_temp.assert_archive(13,(select count(*)=1 from public.get_descendants('22222222-2222-4000-8000-000000000001',3)),'recursive descendant projection');
select pg_temp.assert_archive(14,(select generation=2 from public.get_member_generation_map() where member_id='22222222-2222-4000-8000-000000000002'),'generation from recorded root');
set local "request.jwt.claim.sub"='11111111-1111-4000-8000-000000000001';
insert into public.family_members(first_name) values('New official record');
select pg_temp.assert_archive(15,exists(select 1 from public.family_members where first_name='New official record'),'administrator writes records');
select pg_temp.assert_archive(16,pg_temp.denied($q$insert into public.relationships(relationship_type,parent_id,child_id) values('PARENT_CHILD','22222222-2222-4000-8000-000000000002','22222222-2222-4000-8000-000000000001')$q$),'ancestry cycles rejected');
select pg_temp.assert_archive(17,(select count(*)=1 from public.upcoming_events('2030-02-28',0) where member_id='22222222-2222-4000-8000-000000000001'),'leap birthday mapped to February 28');
select pg_temp.assert_archive(18,pg_temp.denied($q$delete from public.audit_logs$q$),'audit log cannot be modified');
reset role;
select pg_temp.assert_archive(19,pg_temp.denied($q$update public.profiles set status='SUSPENDED' where id='11111111-1111-4000-8000-000000000001'$q$),'last active super administrator protected');
select pg_temp.assert_archive(20,pg_temp.denied($q$insert into public.notifications(user_id,event_type,subject_member_id,event_year) values('11111111-1111-4000-8000-000000000002','BIRTHDAY','22222222-2222-4000-8000-000000000001',2030)$q$),'duplicate notification key rejected');
select pg_temp.assert_archive(21,(select count(*)=4 and not bool_or(public) from storage.buckets where id in ('member-photos','documents','gallery','house')),'all archive buckets are private');
select pg_temp.assert_archive(22,exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='archive_buckets_private' and permissive='RESTRICTIVE'),'direct archive access is restricted');

set local role authenticated;
set local "request.jwt.claim.sub"='11111111-1111-4000-8000-000000000002';
select pg_temp.assert_archive(23,not exists(select 1 from public.member_photos where id='33333333-3333-4000-8000-000000000001'),'portrait captions of restricted people stay private');
select pg_temp.assert_archive(24,exists(select 1 from public.authorized_primary_photo('33333333-3333-4000-8000-000000000001')),'restricted portrait can be signed');
select pg_temp.assert_archive(25,not exists(select 1 from public.family_documents where id='33333333-3333-4000-8000-000000000002'),'tagging restricted people protects documents');
select pg_temp.assert_archive(26,not exists(select 1 from public.family_addresses where id='33333333-3333-4000-8000-000000000003'),'private linked address is inaccessible');
select pg_temp.assert_archive(27,not exists(select 1 from storage.objects where id='33333333-3333-4000-8000-000000000004'),'private object inaccessible through alternative permissive policy');
select pg_temp.assert_archive(28,pg_temp.denied($q$insert into public.update_requests(member_id,field,proposed_value,status) values('22222222-2222-4000-8000-000000000001','first_name','"fake"'::jsonb,'APPROVED')$q$),'cannot forge approved corrections');
select pg_temp.assert_archive(29,public.my_account_status()='ACTIVE','caller reads own access state');
set local "request.jwt.claim.sub"='11111111-1111-4000-8000-000000000003';
select pg_temp.assert_archive(30,not exists(select 1 from public.authorized_primary_photo('33333333-3333-4000-8000-000000000001')),'suspended account cannot sign primary portrait');
select pg_temp.assert_archive(31,not exists(select 1 from public.get_member_generation_map()),'suspended account cannot access generation map');
set local "request.jwt.claim.sub"='11111111-1111-4000-8000-000000000002';
select pg_temp.assert_archive(32,not exists(select 1 from public.get_member_generation_map() where member_id='22222222-2222-4000-8000-000000000003'),'generation map excludes hidden relatives');
set local "request.jwt.claim.sub"='11111111-1111-4000-8000-000000000001';
select pg_temp.assert_archive(33,pg_temp.denied($q$update public.family_members set birth_date='1900-01-01',birth_date_precision='EXACT' where id='22222222-2222-4000-8000-000000000002'$q$),'date correction cannot invalidate recorded parent age');
set local "request.jwt.claim.sub"='11111111-1111-4000-8000-000000000003';
select pg_temp.assert_archive(34,not public.address_visible('33333333-3333-4000-8000-000000000003'),'suspended account cannot query address authorization');
rollback;

