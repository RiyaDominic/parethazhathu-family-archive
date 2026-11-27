-- Object paths may only be registered by the validation function, never by browser clients.
create or replace function public.register_verified_media(actor uuid, collection text, metadata jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
  if collection not in ('member_photos','family_gallery','family_documents') or actor is null then
    raise exception 'Invalid media collection';
  end if;
  perform 1 from public.profiles p join public.user_roles r on r.user_id=p.id
    where p.id=actor and p.status='ACTIVE' and r.role in ('SUPER_ADMIN','FAMILY_ADMIN') for share of p,r;
  if not found then raise exception 'Administrator access required'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'role','authenticated')::text,true);
  perform set_config('request.jwt.claim.sub',actor::text,true);
  execute format('insert into public.%I (id,member_id,bucket,object_path,thumbnail_path,mime_type,size_bytes,checksum,uploaded_by,title_en,title_ml,caption_en,caption_ml,category,tagged_member_ids,visibility,taken_date,taken_date_precision)
    select x.id,x.member_id,x.bucket,x.object_path,x.thumbnail_path,x.mime_type,x.size_bytes,x.checksum,$2,x.title_en,x.title_ml,x.caption_en,x.caption_ml,x.category,x.tagged_member_ids,x.visibility,x.taken_date,coalesce(x.taken_date_precision,''UNKNOWN'')
    from jsonb_populate_record(null::public.%I,$1) x',collection,collection)
    using metadata,actor;
end $$;
revoke all on function public.register_verified_media(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.register_verified_media(uuid,text,jsonb) to service_role;

-- The row policy limits document metadata edits, including its linked person, to active administrators.
grant update(member_id) on public.family_documents to authenticated;
