-- Directory filtering always starts from the privacy-projected member view.
create or replace function public.search_family_directory(query_text text default '',status_filter text default null,branch_filter uuid default null,generation_filter integer default null,sort_desc boolean default false,page_offset integer default 0,page_size integer default 24)
returns setof public.member_directory language plpgsql stable security invoker set search_path='' as $$
declare branch_ids uuid[]; generation_ids uuid[]; term text:=public.normalize_name(trim(coalesce(query_text,'')));
begin
 if branch_filter is not null then select coalesce(array_agg(b.id),'{}') into branch_ids from public.get_branch_tree(branch_filter) b;end if;
 if generation_filter is not null then select coalesce(array_agg(g.member_id),'{}') into generation_ids from public.get_member_generation_map() g where g.generation=generation_filter;end if;
 return query
 with candidates as materialized (
 select m as person,public.normalize_name(concat_ws(' ',m.first_name,m.middle_name,m.last_name,m.name_ml)) as search_value
 from public.member_directory m where (status_filter is null or m.status=status_filter)
 and (branch_ids is null or m.id=any(branch_ids)) and (generation_ids is null or m.id=any(generation_ids))
 )
 select (c.person).* from candidates c
 where term='' or strpos(c.search_value,term)>0 or extensions.word_similarity(term,c.search_value)>0.64
 order by case when term<>'' then extensions.word_similarity(term,c.search_value) end desc,
 case when not sort_desc then c.search_value end asc,case when sort_desc then c.search_value end desc,(c.person).id
 limit greatest(1,least(page_size,100)) offset greatest(page_offset,0);
end $$;
revoke all on function public.search_family_directory(text,text,uuid,integer,boolean,integer,integer) from public,anon;
grant execute on function public.search_family_directory(text,text,uuid,integer,boolean,integer,integer) to authenticated;

create or replace function public.import_genealogy(batch jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item jsonb; edge jsonb; lookup jsonb:='{}'; mid uuid; inserted_count int:=0; skipped int:=0; edge_count int:=0; a uuid; b uuid; dt date;
begin
 if not public.is_admin() then raise exception 'Administrator required';end if;
 if jsonb_typeof(batch->'people') is distinct from 'array' or jsonb_typeof(batch->'relationships') is distinct from 'array'
 or jsonb_array_length(batch->'people') not between 1 and 2000 or jsonb_array_length(batch->'relationships')>8000 then raise exception 'Invalid batch';end if;
 perform pg_advisory_xact_lock(19371767);
 for item in select value from jsonb_array_elements(batch->'people') loop
 if coalesce(item->>'ref','')='' or lookup ? (item->>'ref') then raise exception 'Duplicate or missing input reference';end if;
 dt:=nullif(item->>'birth_date','')::date;
 -- Identical names are only candidates: never attach edges to an existing person without human review.
 if coalesce(nullif(item->>'first_name',''),nullif(item->>'name_ml',''),nullif(item->>'last_name','')) is not null and exists(select 1 from public.family_members m
 where m.deleted_at is null and lower(coalesce(m.first_name,''))=lower(coalesce(item->>'first_name',''))
 and lower(coalesce(m.last_name,''))=lower(coalesce(item->>'last_name','')) and coalesce(m.name_ml,'')=coalesce(item->>'name_ml','')
 and (dt is null or m.birth_date is null or m.birth_date=dt)) then
 skipped:=skipped+1; lookup:=lookup||jsonb_build_object(item->>'ref',null);continue;
 end if;
 insert into public.family_members(first_name,last_name,name_ml,gender,status,birth_date,birth_date_precision,death_date,death_date_precision)
 values(nullif(item->>'first_name',''),nullif(item->>'last_name',''),nullif(item->>'name_ml',''),coalesce(item->>'gender','UNKNOWN'),item->>'status',dt,item->>'birth_date_precision',nullif(item->>'death_date','')::date,item->>'death_date_precision') returning id into mid;
 lookup:=lookup||jsonb_build_object(item->>'ref',mid); inserted_count:=inserted_count+1;
 end loop;
 for edge in select value from jsonb_array_elements(batch->'relationships') loop
 if not (lookup ? (edge->>'a') and lookup ? (edge->>'b')) then raise exception 'Unresolved import reference';end if;
 a:=(lookup->>(edge->>'a'))::uuid;b:=(lookup->>(edge->>'b'))::uuid;
 if a is null or b is null then continue;end if;
 if edge->>'type'='SPOUSE' then insert into public.relationships(relationship_type,spouse_a_id,spouse_b_id) values('SPOUSE',least(a,b),greatest(a,b)) on conflict do nothing;
 elsif edge->>'type'='PARENT_CHILD' then insert into public.relationships(relationship_type,parent_id,child_id) values('PARENT_CHILD',a,b) on conflict do nothing;
 else raise exception 'Unknown relationship';end if;
 if found then edge_count:=edge_count+1;end if;
 end loop;
 return jsonb_build_object('inserted',inserted_count,'skipped',skipped,'relationships',edge_count);
end $$;
revoke all on function public.import_genealogy(jsonb) from public,anon;
grant execute on function public.import_genealogy(jsonb) to authenticated;

-- Conservatively reject ambiguous administrative merges rather than guessing official facts.
create or replace function public.merge_genealogy(retain_id uuid,archive_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare table_name text; a public.family_members; b public.family_members;
begin
 if not public.is_admin() or retain_id=archive_id then raise exception 'Invalid merge';end if;
 perform pg_advisory_xact_lock(19371767);
 perform 1 from public.family_members where id in(retain_id,archive_id) order by id for update;
 select * into a from public.family_members where id=retain_id and deleted_at is null;
 select * into b from public.family_members where id=archive_id and deleted_at is null;
 if a.id is null or b.id is null or a.status<>b.status or a.visibility<>b.visibility or a.hide_birth_date<>b.hide_birth_date
 or a.privacy_reviewed<>b.privacy_reviewed or (b.birth_date is not null and b.birth_date is distinct from a.birth_date)
 or (b.death_date is not null and b.death_date is distinct from a.death_date) then raise exception 'Review conflicting identity, dates or privacy settings first';end if;
 if exists(select from public.profiles where member_id=archive_id) or exists(select from public.family_invitations where member_id=archive_id and status='PENDING')
 or exists(select from public.notifications where subject_member_id=archive_id) then raise exception 'Linked accounts, pending invitations and deliveries need individual review';end if;
 update public.relationships set parent_id=case when parent_id=archive_id then retain_id else parent_id end,
 child_id=case when child_id=archive_id then retain_id else child_id end where parent_id=archive_id or child_id=archive_id;
 update public.relationships set spouse_a_id=least(retain_id,case when spouse_a_id=archive_id then spouse_b_id else spouse_a_id end),
 spouse_b_id=greatest(retain_id,case when spouse_a_id=archive_id then spouse_b_id else spouse_a_id end)
 where spouse_a_id=archive_id or spouse_b_id=archive_id;
 update public.family_branches set root_member_id=retain_id where root_member_id=archive_id;
 foreach table_name in array array['branch_members','member_addresses','member_photos','family_gallery','family_documents','family_events','update_requests'] loop
 execute format('update public.%I set member_id=$1 where member_id=$2',table_name) using retain_id,archive_id;
 end loop;
 foreach table_name in array array['member_photos','family_gallery','family_documents'] loop
 execute format('update public.%I set tagged_member_ids=array(select distinct v from unnest(array_replace(tagged_member_ids,$2,$1)) v) where $2=any(tagged_member_ids)',table_name) using retain_id,archive_id;
 end loop;
 update public.family_members set is_root_ancestor=a.is_root_ancestor or b.is_root_ancestor,profile_photo_id=coalesce(a.profile_photo_id,b.profile_photo_id) where id=retain_id;
 update public.family_members set deleted_at=now() where id=archive_id;
 insert into public.audit_logs(actor_id,action,table_name,record_id,after_data) values(auth.uid(),'MERGE','family_members',retain_id,jsonb_build_object('archived_id',archive_id));
end $$;
revoke all on function public.merge_genealogy(uuid,uuid) from public,anon;
grant execute on function public.merge_genealogy(uuid,uuid) to authenticated;

create or replace function public.add_family_connection(person_id uuid,other_id uuid default null,new_first_name text default null,connection_kind text default null,parent_kind_value text default 'UNKNOWN')
returns uuid language plpgsql security invoker set search_path='' as $$
declare other_person uuid:=other_id;
begin
 if not public.is_admin() then raise exception 'Administrator required';end if;
 if not exists(select from public.family_members where id=person_id and deleted_at is null) then raise exception 'Unavailable record';end if;
 if other_person is null then
 if nullif(trim(new_first_name),'') is null or length(new_first_name)>500 then raise exception 'Name required';end if;
 insert into public.family_members(first_name) values(trim(new_first_name)) returning id into other_person;
 elsif not exists(select from public.family_members where id=other_person and deleted_at is null) then raise exception 'Unavailable record';end if;
 if connection_kind='SPOUSE' then insert into public.relationships(relationship_type,spouse_a_id,spouse_b_id) values('SPOUSE',least(person_id,other_person),greatest(person_id,other_person));
 elsif connection_kind in('PARENT','CHILD') then insert into public.relationships(relationship_type,parent_id,child_id,parent_kind) values('PARENT_CHILD',case when connection_kind='PARENT' then other_person else person_id end,case when connection_kind='PARENT' then person_id else other_person end,parent_kind_value);
 else raise exception 'Invalid relationship';end if;
 return other_person;
end $$;
revoke all on function public.add_family_connection(uuid,uuid,text,text,text) from public,anon;
grant execute on function public.add_family_connection(uuid,uuid,text,text,text) to authenticated;
create or replace function public.get_person_branches(person_id uuid)
returns setof public.family_branches language sql stable security invoker set search_path='' as $$
select b.* from public.family_branches b where exists(select 1 from public.get_branch_tree(b.id) p where p.id=person_id) order by b.title_en,b.id
$$;
create or replace function public.move_member_photo_earlier(person_id uuid,photo_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare previous_id uuid; pos integer;
begin
 if not public.is_admin() then raise exception 'Administrator required';end if;
 perform 1 from public.family_members m where m.id=person_id for update;
 with ordered as (select id,row_number() over(order by display_order,created_at,id) rn from public.member_photos where member_id=person_id and deleted_at is null)
 update public.member_photos p set display_order=o.rn from ordered o where p.id=o.id and p.display_order<>o.rn;
 select display_order into pos from public.member_photos where id=photo_id and member_id=person_id and deleted_at is null;
 if pos is null or pos<=1 then return;end if;
 select id into previous_id from public.member_photos where member_id=person_id and deleted_at is null and display_order=pos-1;
 update public.member_photos set display_order=case when id=photo_id then pos-1 else pos end where id in(photo_id,previous_id);
end $$;
revoke all on function public.get_person_branches(uuid),public.move_member_photo_earlier(uuid,uuid) from public,anon;
grant execute on function public.get_person_branches(uuid),public.move_member_photo_earlier(uuid,uuid) to authenticated;
create or replace function public.get_tree_branch_labels(visible_ids uuid[])
returns table(member_id uuid,id uuid,title_en text,title_ml text,color text)
language sql stable security invoker set search_path='' as $$
select p.id,b.id,b.title_en,b.title_ml,b.color from public.family_branches b cross join lateral public.get_branch_tree(b.id) p
where p.id=any(visible_ids[1:200]) order by b.title_en,b.id
$$;
revoke all on function public.get_tree_branch_labels(uuid[]) from public,anon;
grant execute on function public.get_tree_branch_labels(uuid[]) to authenticated;
