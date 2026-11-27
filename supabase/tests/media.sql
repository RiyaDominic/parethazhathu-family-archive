begin;
select '1..5';
create function pg_temp.media_ok(n int, ok boolean, note text) returns text language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'Media test % failed: %',n,note;end if;return 'ok '||n||' - '||note;end $$;
select pg_temp.media_ok(1,not has_function_privilege('authenticated','public.register_verified_media(uuid,text,jsonb)','EXECUTE'),'authenticated browsers cannot register arbitrary object paths');
select pg_temp.media_ok(2,not has_function_privilege('anon','public.register_verified_media(uuid,text,jsonb)','EXECUTE'),'anonymous users cannot register files');
insert into auth.users(id,email) values ('0156671b-b274-4f41-a0d8-d7e4c8960801','qa-storage-admin@example.invalid');
insert into family_members(id,first_name) values ('0156671b-b274-4f41-a0d8-d7e4c8960802','Synthetic storage admin');
insert into profiles(id,member_id,status) values('0156671b-b274-4f41-a0d8-d7e4c8960801','0156671b-b274-4f41-a0d8-d7e4c8960802','ACTIVE');
insert into user_roles(user_id,role) values('0156671b-b274-4f41-a0d8-d7e4c8960801','FAMILY_ADMIN');
set local role service_role;
do $$begin perform public.register_verified_media('0156671b-b274-4f41-a0d8-d7e4c8960801','family_gallery','{"id":"0156671b-b274-4f41-a0d8-d7e4c8960803","bucket":"gallery","object_path":"qa.webp","mime_type":"image/webp","size_bytes":75,"visibility":"ALL_MEMBERS","tagged_member_ids":[]}');end $$;
reset role;
select pg_temp.media_ok(3,exists(select from family_gallery where id='0156671b-b274-4f41-a0d8-d7e4c8960803' and uploaded_by='0156671b-b274-4f41-a0d8-d7e4c8960801'),'validated metadata stores accountable uploader');
select pg_temp.media_ok(4,exists(select from audit_logs where record_id='0156671b-b274-4f41-a0d8-d7e4c8960803' and actor_id='0156671b-b274-4f41-a0d8-d7e4c8960801'),'audit event retains verified actor');
select pg_temp.media_ok(5,not has_column_privilege('authenticated','public.family_gallery','object_path','UPDATE'),'clients cannot redirect existing gallery files');
rollback;
