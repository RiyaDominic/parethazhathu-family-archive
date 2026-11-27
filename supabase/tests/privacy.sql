begin;
select '1..1';
do $$
declare admin_id uuid:=gen_random_uuid(); owner_person uuid:=gen_random_uuid(); person uuid:=gen_random_uuid(); snapshot jsonb;
begin
 insert into auth.users(id,email) values(admin_id,'privacy-test@example.invalid');
 insert into public.family_members(id,status) values(owner_person,'LIVING'),(person,'LIVING');
 insert into public.profiles(id,member_id,status) values(admin_id,owner_person,'ACTIVE');
 insert into public.user_roles(user_id,role) values(admin_id,'SUPER_ADMIN');
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 snapshot:=public.privacy_removal_preview(person);
 if (snapshot->>'private_address_count')::integer is distinct from 0 then raise exception 'Preview address count missing'; end if;
 begin
  perform public.prepare_privacy_removal(person,person,'{}');
  raise exception 'Stale preview accepted';
 exception when raise_exception then if sqlerrm<>'Review current removal details' then raise;end if; end;
 perform public.prepare_privacy_removal(person,person,snapshot);
 if exists(select from public.family_members where id=person) or public.privacy_cleanup_job(person) is null then raise exception 'Removal job not prepared';end if;
 perform public.finish_privacy_removal(person);
 if (public.privacy_cleanup_job(person)->>'complete')::boolean is distinct from true then raise exception 'Removal not finalized';end if;
end $$;
select 'ok 1 - privacy removal checks its preview, deletes the record and tracks cleanup';
rollback;
