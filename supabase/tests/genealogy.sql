-- A transaction against a migrated, disposable Supabase project.
begin;
insert into auth.users(id,email) values ('051175f5-40f5-49e5-8711-278bd6a458c1','genealogy-admin@example.invalid');
insert into public.family_members(id,first_name,status,is_root_ancestor) values
('051175f5-40f5-49e5-8711-278bd6a458c2','Test ancestor','HISTORICAL',true);
insert into public.profiles(id,member_id,status) values ('051175f5-40f5-49e5-8711-278bd6a458c1','051175f5-40f5-49e5-8711-278bd6a458c2','ACTIVE');
insert into public.user_roles(user_id,role) values ('051175f5-40f5-49e5-8711-278bd6a458c1','FAMILY_ADMIN');
set local role authenticated;
select set_config('request.jwt.claim.sub','051175f5-40f5-49e5-8711-278bd6a458c1',true);
do $$ declare
 root_id uuid:='051175f5-40f5-49e5-8711-278bd6a458c2'; child uuid; old_child uuid; branch_id uuid;
 r jsonb; sample jsonb:='{"people":[{"ref":"a","first_name":"Synthetic import","status":"HISTORICAL","birth_date_precision":"UNKNOWN","death_date_precision":"UNKNOWN"}],"relationships":[]}';
begin
 child:=public.add_family_connection(root_id,null,'Test child','CHILD','UNKNOWN');
 if not exists(select from public.get_descendants(root_id,1) where id=child) then raise exception 'Missing child';end if;
 insert into public.family_branches(title_en,root_member_id) values('Test branch',root_id) returning id into branch_id;
 if not exists(select from public.get_person_branches(child) where id=branch_id) then raise exception 'Missing branch';end if;
 if not exists(select from public.get_tree_branch_labels(array[child]) where member_id=child) then raise exception 'Missing tree labels';end if;
 if not exists(select from public.search_family_directory('child',null,branch_id,2,false,0,10) where id=child) then raise exception 'Filtered search failed';end if;
 r:=public.import_genealogy(sample);if (r->>'inserted')::int<>1 then raise exception 'Import missing';end if;
 r:=public.import_genealogy(sample);if (r->>'skipped')::int<>1 then raise exception 'Duplicate imported';end if;
 insert into public.family_members(first_name,status) values ('Duplicate synthetic test','HISTORICAL') returning id into old_child;
 perform public.merge_genealogy(child,old_child);
 if exists(select from public.member_directory where id=old_child) or not exists(select from public.audit_logs where record_id=child and action='MERGE') then raise exception 'Merge or audit failed';end if;
end $$;
rollback;
