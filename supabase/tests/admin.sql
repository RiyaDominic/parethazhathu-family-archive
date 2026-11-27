-- SQL assertion suite. Run with psql -v ON_ERROR_STOP=1 after the migrations.
begin;
select '1..1';
insert into auth.users(id,email) values
('52ed0000-0000-4000-8000-000000000001','super@example.invalid'),
('52ed0000-0000-4000-8000-000000000002','member@example.invalid');
insert into public.family_members(id) values ('52ed0000-0000-4000-8000-000000000011'),('52ed0000-0000-4000-8000-000000000012');
insert into public.profiles(id,member_id,status) values
('52ed0000-0000-4000-8000-000000000001','52ed0000-0000-4000-8000-000000000011','ACTIVE'),
('52ed0000-0000-4000-8000-000000000002','52ed0000-0000-4000-8000-000000000012','ACTIVE');
insert into public.user_roles(user_id,role) values ('52ed0000-0000-4000-8000-000000000001','SUPER_ADMIN'),('52ed0000-0000-4000-8000-000000000002','FAMILY_MEMBER');

set local role authenticated;
select set_config('request.jwt.claim.sub','52ed0000-0000-4000-8000-000000000002',true);
do $$ begin
  if exists(select from public.admin_accounts) then raise exception 'Account directory exposed';end if;
  begin perform public.manage_account('52ed0000-0000-4000-8000-000000000001','ACTIVE','FAMILY_MEMBER');
    raise exception 'Member changed another account';exception when insufficient_privilege then null;end;
  begin perform public.export_family_archive();raise exception 'Member exported archive';exception when insufficient_privilege then null;end;
end $$;

select set_config('request.jwt.claim.sub','52ed0000-0000-4000-8000-000000000001',true);
do $$ declare payload jsonb;begin
  if not exists(select from public.admin_accounts where id='52ed0000-0000-4000-8000-000000000002') then raise exception 'Account lookup failed';end if;
  begin perform public.manage_account('52ed0000-0000-4000-8000-000000000001','ACTIVE','FAMILY_MEMBER');
    raise exception 'Self-demotion permitted';exception when insufficient_privilege then null;end;
  perform public.manage_account('52ed0000-0000-4000-8000-000000000002','SUSPENDED','FAMILY_MEMBER');
  if not exists(select from public.admin_accounts where id='52ed0000-0000-4000-8000-000000000002' and status='SUSPENDED') then raise exception 'Status change failed';end if;
  payload:=public.export_family_archive();
  if not payload ? 'family_members' or payload ? 'profiles' or payload ? 'family_invitations' then raise exception 'Bad export fields';end if;
  if not exists(select from public.audit_logs where action='EXPORT' and actor_id=auth.uid()) then raise exception 'Missing export audit';end if;
end $$;
select set_config('request.jwt.claim.sub','52ed0000-0000-4000-8000-000000000002',true);
do $$begin
  if public.is_active_user() then raise exception 'Suspended user has access';end if;
  if exists(select from public.admin_accounts) then raise exception 'Suspended user reads account directory';end if;
end$$;
select 'ok 1 - admin account management and private export obey access controls and audit changes';
rollback;
