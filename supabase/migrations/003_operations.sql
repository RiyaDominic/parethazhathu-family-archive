-- Trusted workflows. All SQL inputs are validated independently of Edge Function validation.
create unique index if not exists invitations_pending_email on public.family_invitations(lower(email)) where status='PENDING';
create unique index if not exists invitations_pending_member on public.family_invitations(member_id) where status='PENDING';
create schema if not exists archive_jobs;
revoke all on schema archive_jobs from public,anon,authenticated;
create table if not exists archive_jobs.invite_attempts(actor uuid not null, attempted_at timestamptz not null default now());
create index if not exists invite_attempts_time on archive_jobs.invite_attempts(actor,attempted_at);
alter table archive_jobs.invite_attempts enable row level security;

-- Consume in a separate transaction before mutation; duplicate/invalid attempts count.
create or replace function public.take_invitation_attempt(caller_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform set_config('request.jwt.claim.sub',caller_id::text,true);
  if caller_id is null or not public.is_admin() then raise exception 'access denied'; end if;
  perform pg_advisory_xact_lock(hashtextextended('invite:'||caller_id::text,0));
  if (select count(*) from archive_jobs.invite_attempts a where a.actor=caller_id and a.attempted_at>now()-interval '10 minutes')>=10 then return false; end if;
  insert into archive_jobs.invite_attempts(actor) values(caller_id);
  delete from archive_jobs.invite_attempts where attempted_at<now()-interval '1 day';
  return true;
end; $$;
revoke all on function public.take_invitation_attempt(uuid) from public,anon,authenticated;
grant execute on function public.take_invitation_attempt(uuid) to service_role;

create or replace function public.manage_invitation(actor_id uuid,operation text,target_email text,target_member uuid,target_role text,target_id uuid,new_hash text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare inv public.family_invitations%rowtype; actor uuid := actor_id;
begin
  perform set_config('request.jwt.claim.sub',actor_id::text,true);
  if not public.is_admin() or actor is null then raise exception 'access denied'; end if;
  if new_hash is null or new_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid token'; end if;
  if operation='send' then
    target_email:=lower(trim(target_email));
    if target_email is null or target_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or length(target_email)>320
      or target_role is null or target_role not in ('FAMILY_MEMBER','FAMILY_ADMIN','SUPER_ADMIN') then raise exception 'invalid invitation'; end if;
    if target_role<>'FAMILY_MEMBER' and not public.is_super_admin() then raise exception 'forbidden role'; end if;
    if not exists(select 1 from public.family_members where id=target_member and deleted_at is null)
      or exists(select 1 from public.profiles where member_id=target_member)
      or exists(select 1 from auth.users u join public.profiles p on p.id=u.id where lower(u.email)=target_email) then raise exception 'unavailable'; end if;
    update public.family_invitations set status='EXPIRED' where status='PENDING' and expires_at<=now() and (email=target_email or member_id=target_member);
    insert into public.family_invitations(email,member_id,role,token_hash,status,expires_at,created_by,updated_by)
    values(target_email,target_member,target_role,new_hash,'PENDING',now()+interval '24 hours',actor,actor) returning * into inv;
  elsif operation in ('revoke','resend') then
    select * into strict inv from public.family_invitations where id=target_id for update;
    if inv.role<>'FAMILY_MEMBER' and not public.is_super_admin() then raise exception 'forbidden role'; end if;
    if inv.status not in ('PENDING','EXPIRED') then raise exception 'unavailable'; end if;
    if operation='revoke' then
      update public.family_invitations set status='REVOKED',updated_by=actor where id=inv.id returning * into inv;
    else
      if exists(select 1 from public.profiles where member_id=inv.member_id)
        or not exists(select 1 from public.family_members where id=inv.member_id and deleted_at is null) then raise exception 'unavailable'; end if;
      update public.family_invitations set token_hash=new_hash,status='PENDING',expires_at=now()+interval '24 hours',updated_by=actor where id=inv.id returning * into inv;
    end if;
  else raise exception 'unknown operation'; end if;
  return jsonb_build_object('id',inv.id,'email',inv.email,'status',inv.status);
end; $$;
revoke all on function public.manage_invitation(uuid,text,text,uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.manage_invitation(uuid,text,text,uuid,text,uuid,text) to service_role;

create or replace function public.consume_invitation(signup_user uuid,token_digest text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare inv public.family_invitations%rowtype;
begin
  select i.* into strict inv from public.family_invitations i join auth.users u on u.id=signup_user
    and lower(u.email)=lower(i.email) and u.email_confirmed_at is not null
    where i.token_hash=token_digest and i.expires_at>now() and i.status='PENDING' for update of i;
  if not exists(select 1 from public.profiles p join public.user_roles r on r.user_id=p.id
    where p.id=coalesce(inv.updated_by,inv.created_by) and p.status='ACTIVE'
    and (r.role='SUPER_ADMIN' or (r.role='FAMILY_ADMIN' and inv.role='FAMILY_MEMBER')))
    then raise exception 'invitation issuer unavailable'; end if;
  perform 1 from public.family_members where id=inv.member_id and deleted_at is null for update;
  if not found then raise exception 'member unavailable'; end if;
  if exists(select 1 from public.profiles where id=signup_user or member_id=inv.member_id) then raise exception 'already linked'; end if;
  insert into public.profiles(id,member_id,status,preferred_language) values(signup_user,inv.member_id,'ACTIVE','en');
  insert into public.user_roles(user_id,role) values(signup_user,inv.role);
  insert into public.notification_preferences(user_id) values(signup_user) on conflict do nothing;
  update public.family_invitations set status='ACCEPTED' where id=inv.id;
end; $$;
revoke all on function public.consume_invitation(uuid,text) from public,anon,authenticated;
grant execute on function public.consume_invitation(uuid,text) to service_role;

create or replace function public.review_correction(target_id uuid,result text,reviewer_note text,revised_value text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare r public.update_requests%rowtype; final_value text;
begin
  if not public.is_admin() then raise exception 'access denied'; end if;
  if result is null or result not in ('APPROVED','REJECTED') or length(reviewer_note)>4000 then raise exception 'invalid decision'; end if;
  select * into strict r from public.update_requests where id=target_id and status='PENDING' for update;
  if result='APPROVED' then
    if r.field is null or r.field not in ('first_name','middle_name','last_name','name_ml','nickname','house_name','baptismal_name','occupation_en','occupation_ml','biography_en','biography_ml','parish') then raise exception 'unsupported field'; end if;
    if revised_value is null and jsonb_typeof(r.proposed_value)<>'string' then raise exception 'unsupported value'; end if;
    final_value:=coalesce(revised_value,r.proposed_value#>>'{}');
    if final_value is null or length(final_value)>16000 then raise exception 'invalid value'; end if;
    execute format('update public.family_members set %I=$1,updated_by=$2 where id=$3 and deleted_at is null',r.field) using final_value,auth.uid(),r.member_id;
    if not exists(select 1 from public.family_members where id=r.member_id and deleted_at is null) then raise exception 'unavailable'; end if;
  end if;
  update public.update_requests set status=result,review_note=reviewer_note where id=target_id;
  if exists(select 1 from public.profiles where id=r.user_id and status='ACTIVE') then
    insert into public.notifications(user_id,event_type,title_en,title_ml,body_en,body_ml,web_enabled)
    values(r.user_id,'CORRECTION','Correction reviewed','തിരുത്തൽ പരിശോധിച്ചു',
      case result when 'APPROVED' then 'Your suggested correction was approved.' else 'Your suggested correction was declined.' end,
      case result when 'APPROVED' then 'നിങ്ങളുടെ തിരുത്തൽ അംഗീകരിച്ചു.' else 'നിങ്ങളുടെ തിരുത്തൽ നിരസിച്ചു.' end,true);
  end if;
end; $$;
revoke all on function public.review_correction(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.review_correction(uuid,text,text,text) to authenticated;

-- Service-only delivery pipeline. A claim has a lease so a crashed worker can retry.
alter table public.notification_deliveries add column if not exists lease_token uuid;
alter table public.notification_deliveries add column if not exists lease_until timestamptz;
alter table public.notification_deliveries add column if not exists first_attempt_at timestamptz;
create index if not exists deliveries_due on public.notification_deliveries(next_retry_at,lease_until) where status in ('PENDING','FAILED');
create or replace function archive_jobs.matches_date(event_date date, local_day date, leap_rule text)
returns boolean language sql immutable set search_path=pg_catalog as $$
  select case when extract(month from event_date)=2 and extract(day from event_date)=29
    and extract(day from (make_date(extract(year from local_day)::int,3,1)-1))=28
    then to_char(local_day,'MMDD')=case leap_rule when 'MAR01' then '0301' else '0228' end
    else to_char(event_date,'MMDD')=to_char(local_day,'MMDD') end
$$;

create or replace function archive_jobs.kolkata_day(moment timestamptz)
returns date language sql stable set search_path=pg_catalog as $$ select (moment at time zone 'Asia/Kolkata')::date $$;

create or replace function public.queue_daily_reminders()
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
declare local_day date:=archive_jobs.kolkata_day(now()); total int; leap_rule text;
begin
  select feb29_rule into leap_rule from public.family_settings limit 1;
  with eligible as (
    select p.id as recipient,m.id as subject,ev.kind,extract(year from local_day)::int-extract(year from ev.event_day)::int as years_elapsed,coalesce(nullif(trim(concat_ws(' ',m.first_name,m.middle_name,m.last_name)),''),'our family member') as en,
      coalesce(nullif(m.name_ml,''),nullif(m.first_name,''),'കുടുംബാംഗം') as ml,
      case ev.kind when 'BIRTHDAY' then coalesce(pref.birthday_email,true) else coalesce(pref.memorial_email,true) end as wants_email,
      case ev.kind when 'BIRTHDAY' then coalesce(pref.birthday_web,true) else coalesce(pref.memorial_web,true) end as wants_web
    from public.family_members m cross join public.profiles p join public.user_roles r on r.user_id=p.id
    left join public.notification_preferences pref on pref.user_id=p.id
    cross join lateral (values ('BIRTHDAY',m.birth_date,m.birth_date_precision),('MEMORIAL',m.death_date,m.death_date_precision)) ev(kind,event_day,precision_label)
    where p.status='ACTIVE' and m.deleted_at is null and ev.precision_label='EXACT'
      and ev.event_day<=local_day and archive_jobs.matches_date(ev.event_day,local_day,leap_rule)
      and ((ev.kind='BIRTHDAY' and m.status='LIVING') or (ev.kind='MEMORIAL' and m.status in ('DECEASED','HISTORICAL')))
      and (r.role in ('SUPER_ADMIN','FAMILY_ADMIN') or (m.visibility='ALL_MEMBERS' and not public.member_restricted(m)
        and (ev.kind<>'BIRTHDAY' or not public.member_birth_hidden(m))))
  ), inserted as (
    insert into public.notifications(user_id,event_type,subject_member_id,event_year,title_en,title_ml,body_en,body_ml,web_enabled)
    select recipient,kind,subject,extract(year from local_day)::int,
      case kind when 'BIRTHDAY' then 'Happy Birthday – Parethazhathu Family' else 'In Loving Memory – Parethazhathu Family' end,
      case kind when 'BIRTHDAY' then 'ജന്മദിനാശംസകൾ – പാരേത്താഴത്ത് കുടുംബം' else 'സ്നേഹസ്മരണയിൽ – പാരേത്താഴത്ത് കുടുംബം' end,
      case kind when 'BIRTHDAY' then 'Today we celebrate the birthday of '||en||', a beloved member of the Parethazhathu family. May God bless them with good health, happiness and many wonderful years.'
        else 'Today we remember and honour the life of '||en||', a beloved member of our family. '||
          case when years_elapsed=1 then 'Today marks one year since their passing. ' when years_elapsed>1 then 'Today marks '||years_elapsed||' years since their passing. ' else '' end||
          'May their soul rest in eternal peace.' end,
      case kind when 'BIRTHDAY' then 'ഇന്ന് നമ്മുടെ പ്രിയപ്പെട്ട കുടുംബാംഗമായ '||ml||'യുടെ ജന്മദിനം ആഘോഷിക്കുന്നു. ദൈവം ആരോഗ്യവും സന്തോഷവും ദീർഘായുസ്സും നൽകി അനുഗ്രഹിക്കട്ടെ.'
        else 'ഇന്ന് നമ്മുടെ പ്രിയപ്പെട്ട കുടുംബാംഗമായ '||ml||'യെ സ്നേഹത്തോടെ ഓർക്കുന്നു. '||
          case when years_elapsed>0 then 'വേർപാടിന്റെ '||years_elapsed||'-ാം വാർഷികമാണിന്ന്. ' else '' end||'ആത്മാവിന് നിത്യശാന്തി ലഭിക്കട്ടെ.' end,wants_web
    from eligible where wants_web or wants_email on conflict(user_id,event_type,subject_member_id,event_year) do nothing
    returning id,user_id,event_type,subject_member_id
  ), queued as (
    insert into public.notification_deliveries(notification_id,channel,status,attempts,next_retry_at)
    select i.id,'EMAIL','PENDING',0,now() from inserted i join eligible e on e.recipient=i.user_id and e.kind=i.event_type and e.subject=i.subject_member_id and e.wants_email
    on conflict(notification_id,channel) do nothing returning id
  ) select count(*) into total from inserted;
  return total;
end; $$;
revoke all on function public.queue_daily_reminders() from public,anon,authenticated;
grant execute on function public.queue_daily_reminders() to service_role;

create or replace function public.claim_delivery()
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare chosen record; lease uuid:=gen_random_uuid();
begin
  -- An interrupted final attempt or an unclaimed day-old item must become visible
  -- in the delivery-failure report even when no worker could finish its lease.
  update public.notification_deliveries d set status='FAILED',lease_token=null,lease_until=null,
    next_retry_at=null,last_error=coalesce(last_error,'Delivery window expired')
  where d.status in ('PENDING','FAILED') and (d.next_retry_at is not null or d.status='PENDING' or d.lease_until is not null)
    and (d.lease_until is null or d.lease_until<now()) and
    (d.attempts>=3 or d.first_attempt_at<=now()-interval '23 hours' or d.created_at<=now()-interval '24 hours');
  select d.id,n.title_en,n.title_ml,n.body_en,n.body_ml,u.email,
    coalesce(pref.preferred_language,p.preferred_language,'en') as lang into chosen
  from public.notification_deliveries d join public.notifications n on n.id=d.notification_id
    join public.profiles p on p.id=n.user_id and p.status='ACTIVE' join auth.users u on u.id=p.id
    join public.user_roles r on r.user_id=p.id
    left join public.notification_preferences pref on pref.user_id=p.id
    join public.family_members m on m.id=n.subject_member_id and m.deleted_at is null
  where d.status in ('PENDING','FAILED') and d.attempts<3 and coalesce(d.next_retry_at,now())<=now()
    and (d.lease_until is null or d.lease_until<now()) and (d.first_attempt_at is null or d.first_attempt_at>now()-interval '23 hours')
    and ((n.event_type='BIRTHDAY' and m.status='LIVING' and m.birth_date_precision='EXACT' and coalesce(pref.birthday_email,true))
      or (n.event_type='MEMORIAL' and m.status in ('DECEASED','HISTORICAL') and m.death_date_precision='EXACT' and coalesce(pref.memorial_email,true)))
    and (r.role in ('SUPER_ADMIN','FAMILY_ADMIN') or (m.visibility='ALL_MEMBERS' and not public.member_restricted(m)
      and (n.event_type<>'BIRTHDAY' or not public.member_birth_hidden(m))))
    and n.created_at>now()-interval '24 hours'
  order by d.next_retry_at nulls first,d.id for update of d skip locked limit 1;
  if not found then return null; end if;
  update public.notification_deliveries set lease_token=lease,lease_until=now()+interval '2 minutes',attempts=attempts+1,
    first_attempt_at=coalesce(first_attempt_at,now()) where id=chosen.id;
  return jsonb_build_object('id',chosen.id,'lease',lease,'to',chosen.email,'lang',chosen.lang,
    'subject',case chosen.lang when 'ml' then chosen.title_ml else chosen.title_en end,
    'body',case chosen.lang when 'ml' then chosen.body_ml else chosen.body_en end);
end; $$;
revoke all on function public.claim_delivery() from public,anon,authenticated;
grant execute on function public.claim_delivery() to service_role;

create or replace function public.finish_delivery(delivery_id uuid,lease uuid,provider_id text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if provider_id is not null then perform pg_advisory_xact_lock(hashtextextended('mail:'||provider_id,0)); end if;
  update public.notification_deliveries set
    status=case when provider_id is null then 'FAILED' when exists(select 1 from archive_jobs.provider_feedback where message_id=provider_id) then 'BOUNCED' else 'SENT' end,
    provider_message_id=provider_id,last_error=case when provider_id is null then 'Email provider unavailable' end,
    next_retry_at=case when provider_id is null and attempts<3 then now()+interval '30 minutes'*power(4,attempts-1) end,
    lease_token=null,lease_until=null
  where id=delivery_id and lease_token=lease;
  if not found then raise exception 'claim expired'; end if;
  if provider_id is not null then delete from archive_jobs.mail_payloads where mail_payloads.delivery_id=finish_delivery.delivery_id; end if;
end; $$;
revoke all on function public.finish_delivery(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.finish_delivery(uuid,uuid,text) to service_role;

-- Installed by owner after enabling pg_cron, pg_net and Vault and setting three secrets.
-- The job command contains no project credentials. Secrets are read at execution.
create or replace function archive_jobs.invoke(endpoint text)
returns bigint language plpgsql security definer set search_path=pg_catalog as $$
declare base text; secret text; api_key text; request_id bigint;
begin
  if endpoint not in ('daily-reminders','retry-deliveries') then raise exception 'invalid job'; end if;
  select decrypted_secret into strict base from vault.decrypted_secrets where name='project_url';
  select decrypted_secret into strict secret from vault.decrypted_secrets where name='job_secret';
  select decrypted_secret into strict api_key from vault.decrypted_secrets where name='anon_key';
  select net.http_post(url=>rtrim(base,'/')||'/functions/v1/'||endpoint,body=>'{}'::jsonb,
    headers=>jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||api_key,'apikey',api_key,'X-Job-Key',secret),
    timeout_milliseconds=>50000) into request_id;
  return request_id;
end; $$;
create or replace function archive_jobs.install_schedules()
returns void language plpgsql security definer set search_path=pg_catalog as $$
begin
  if not exists(select 1 from pg_extension where extname='pg_cron') or not exists(select 1 from pg_extension where extname='pg_net')
    then raise exception 'enable pg_cron and pg_net'; end if;
  if (select count(distinct name) from vault.decrypted_secrets where name in ('project_url','job_secret','anon_key'))<>3 then raise exception 'missing Vault configuration'; end if;
  perform cron.schedule('archive-daily-reminders','30 1 * * *',$job$select archive_jobs.invoke('daily-reminders')$job$);
  perform cron.schedule('archive-retry-deliveries','*/10 * * * *',$job$select archive_jobs.invoke('retry-deliveries')$job$);
end; $$;
revoke all on all functions in schema archive_jobs from public,anon,authenticated;
-- Feedback can arrive before the sending worker saves its provider ID.
create table if not exists archive_jobs.provider_feedback(
  message_id text primary key, feedback text not null check(feedback in ('email.bounced','email.complained')), received_at timestamptz not null default now()
);
alter table archive_jobs.provider_feedback enable row level security;
create or replace function public.record_delivery_feedback(message_id text, feedback text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('mail:'||message_id,0));
  insert into archive_jobs.provider_feedback values(message_id,feedback,now()) on conflict do nothing;
  update public.notification_deliveries set status='BOUNCED',last_error=feedback,next_retry_at=null
    where provider_message_id=message_id and status<>'BOUNCED';
end; $$;
revoke all on function public.record_delivery_feedback(text,text) from public,anon,authenticated;
grant execute on function public.record_delivery_feedback(text,text) to service_role;
-- Persist the first provider payload so a timeout is retried byte-for-byte even
-- after a language, sender, or template change. Never deliver to a stale mailbox.
create table if not exists archive_jobs.mail_payloads(
  delivery_id uuid primary key references public.notification_deliveries(id) on delete cascade,
  payload jsonb not null
);
alter table archive_jobs.mail_payloads enable row level security;
create or replace function public.lock_mail_payload(target_delivery uuid,lease uuid,proposed jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare frozen jsonb; current_recipient text;
begin
  select u.email into current_recipient from public.notification_deliveries d join public.notifications n on n.id=d.notification_id
    join public.profiles p on p.id=n.user_id and p.status='ACTIVE' join auth.users u on u.id=p.id
    where d.id=target_delivery and d.lease_token=lease and d.lease_until>now() for update of d;
  if current_recipient is null or lower(proposed#>>'{to,0}') is distinct from lower(current_recipient) then return null; end if;
  insert into archive_jobs.mail_payloads values(target_delivery,proposed) on conflict do nothing;
  select payload into strict frozen from archive_jobs.mail_payloads where delivery_id=target_delivery;
  if lower(frozen#>>'{to,0}') is distinct from lower(current_recipient) then return null; end if;
  return frozen;
end; $$;
revoke all on function public.lock_mail_payload(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.lock_mail_payload(uuid,uuid,jsonb) to service_role;
