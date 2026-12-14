-- Ops Hub only. Do not replay historical app migrations against the shared database.
begin;

alter table public.prospects
  add column if not exists status text,
  add column if not exists last_contact_at timestamptz,
  add column if not exists segment text,
  add column if not exists demo_url text,
  add column if not exists demo_built_at timestamptz,
  add column if not exists demo_vercel_project text,
  add column if not exists sales_opener text,
  add column if not exists instagram_handle text;

create or replace function public.ops_status_for_stage(stage text)
returns text language sql immutable set search_path = ''
as $$
  select case stage
    when 'sent' then 'contacted'
    when 'replied' then 'interested'
    when 'meeting_booked' then 'interested'
    when 'audit_proposed' then 'follow_up_needed'
    when 'implementation_proposed' then 'follow_up_needed'
    when 'audit_paid' then 'closed_won'
    when 'won' then 'closed_won'
    when 'delivered' then 'closed_won'
    when 'lost' then 'closed_lost'
    when 'do_not_contact' then 'not_interested'
    else 'new'
  end
$$;

update public.prospects set status = public.ops_status_for_stage(stage::text) where status is null;
alter table public.prospects alter column status set not null;
alter table public.prospects alter column status set default 'new';
do $$ begin
  if not exists(select 1 from pg_constraint where conrelid = 'public.prospects'::regclass and conname = 'ops_prospects_status_check') then
    alter table public.prospects add constraint ops_prospects_status_check
      check (status in ('new','contacted','interested','not_interested','follow_up_needed','closed_won','closed_lost'));
  end if;
end $$;
create index if not exists ops_prospects_segment_status_idx on public.prospects (segment, status);
create index if not exists ops_prospects_company_key_idx on public.prospects (lower(btrim(company)));

create table if not exists public.interactions (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  prospect_id uuid references public.prospects(id) on delete set null,
  prospect_name text not null,
  channel text not null check (channel in ('email','dm','call','demo','website','status','note','follow_up','sms')),
  direction text not null check (direction in ('inbound','outbound','internal')),
  subject text,
  content text,
  actor text not null,
  external_id text,
  external_url text,
  dedupe_key text unique,
  created_at timestamptz not null default now()
);
create index if not exists ops_interactions_recent_idx on public.interactions (occurred_at desc, id desc);
create index if not exists ops_interactions_prospect_idx on public.interactions (prospect_id, occurred_at desc, id desc);
alter table public.interactions enable row level security;
alter table public.interactions force row level security;
drop policy if exists owner_all on public.interactions;
create policy owner_all on public.interactions for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
revoke all on public.interactions from public, anon;
grant select, insert, update, delete on public.interactions to authenticated, service_role;

-- Compatibility with the existing pipeline; explicitly set statuses win.
create or replace function public.ops_sync_legacy_stage() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    if new.status = 'new' and new.stage::text <> 'researched' then
      new.status := public.ops_status_for_stage(new.stage::text);
    end if;
  elsif old.stage is distinct from new.stage and old.status is not distinct from new.status then
    if public.ops_status_for_stage(old.stage::text) is distinct from public.ops_status_for_stage(new.stage::text) then
      new.status := public.ops_status_for_stage(new.stage::text);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists ops_sync_legacy_stage on public.prospects;
create trigger ops_sync_legacy_stage before insert or update of stage on public.prospects
  for each row execute function public.ops_sync_legacy_stage();

create or replace function public.ops_log_prospect_status() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.interactions(prospect_id, prospect_name, channel, direction, subject, content, actor)
  values (new.id, new.company, 'status', 'internal', 'Status changed',
    old.status || ' → ' || new.status,
    coalesce(nullif(current_setting('ops.sales_actor', true), ''), 'Ops Hub'));
  return new;
end $$;
drop trigger if exists ops_log_prospect_status on public.prospects;
create trigger ops_log_prospect_status after update on public.prospects
  for each row when (old.status is distinct from new.status)
  execute function public.ops_log_prospect_status();

create or replace function public.ops_sales_host(value text) returns text
language sql immutable set search_path = '' as $$
  select nullif(lower(regexp_replace(split_part(
    regexp_replace(btrim(coalesce(value,'')), '^https?://', '', 'i'), '/', 1), '^www\.', '', 'i')), '')
$$;
create index if not exists ops_prospects_domain_key_idx on public.prospects (public.ops_sales_host(website));

-- One transaction for dedupe, lookup, prospect update, follow-up, and log.
-- Only the server may execute: never grant to anon/authenticated.
create or replace function public.ops_ingest_interaction(payload jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  p public.prospects%rowtype;
  ids uuid[];
  match_id uuid;
  i public.interactions%rowtype;
  wanted_name text := btrim(payload #>> '{prospect,company}');
  wanted_host text := public.ops_sales_host(payload #>> '{prospect,website}');
  c text := payload->>'channel';
  d text := payload->>'direction';
  happened timestamptz := (payload->>'occurred_at')::timestamptz;
  sender text := payload->>'actor';
  event_key text := 'ingest:' || (payload->>'event_id');
  requested_status text := payload->>'status';
  is_contact boolean := c in ('email','dm','call','demo','sms') and d <> 'internal';
  newer boolean;
begin
  if event_key is null or wanted_name is null or wanted_name = '' or happened is null then
    raise exception using errcode = '22023', message = 'Incomplete interaction';
  end if;
  -- Serializes ingestion to avoid duplicate company creation on concurrent alias matches.
  perform pg_advisory_xact_lock(472801319, 1);
  select * into i from public.interactions where dedupe_key = event_key;
  if found then
    return jsonb_build_object('interaction_id',i.id,'prospect_id',i.prospect_id,'duplicate',true);
  end if;
  if payload ? 'selected_prospect_id' then
    select array[id] into ids from public.prospects where id = (payload->>'selected_prospect_id')::uuid;
    if ids is null then raise exception using errcode = '22023', message = 'Prospect not found'; end if;
  else
  select array_agg(id) into ids from public.prospects
    where lower(btrim(company)) = lower(wanted_name) or
      (wanted_host is not null and public.ops_sales_host(website) = wanted_host);
  end if;
  if cardinality(ids) > 1 then
    raise exception using errcode = 'P0003', message = 'More than one prospect matches';
  end if;
  match_id := ids[1];
  if match_id is null then
    insert into public.prospects(company, website, city, region, contact, stage, deal_owner, discovery_source, instagram_handle)
    values (wanted_name, payload #>> '{prospect,website}', payload #>> '{prospect,city}', payload #>> '{prospect,region}',
      nullif(concat_ws(' · ', payload #>> '{prospect,contact_name}', payload #>> '{prospect,email}'), ''),
      'researched','Samuel',payload #>> '{prospect,discovery_source}',payload #>> '{prospect,instagram_handle}')
    returning id into match_id;
  end if;
  select * into p from public.prospects where id = match_id for update;
  newer := p.last_contact_at is null or p.last_contact_at <= happened;
  perform set_config('ops.sales_actor', sender, true);
  update public.prospects set
    website = coalesce(nullif(website,''), payload #>> '{prospect,website}'),
    city = coalesce(nullif(city,''), payload #>> '{prospect,city}'),
    region = coalesce(nullif(region,''), payload #>> '{prospect,region}'),
    contact = coalesce(nullif(contact,''), nullif(concat_ws(' · ', payload #>> '{prospect,contact_name}', payload #>> '{prospect,email}'), '')),
    discovery_source = coalesce(discovery_source, payload #>> '{prospect,discovery_source}'),
    instagram_handle = coalesce(instagram_handle, payload #>> '{prospect,instagram_handle}'),
    segment = coalesce(payload #>> '{prospect,segment}', segment),
    demo_url = case when payload ? 'demo_url' and (demo_built_at is null or demo_built_at <= coalesce((payload->>'demo_built_at')::timestamptz,happened))
      then payload->>'demo_url' else demo_url end,
    demo_built_at = case when payload ? 'demo_url' and (demo_built_at is null or demo_built_at <= coalesce((payload->>'demo_built_at')::timestamptz,happened))
      then coalesce((payload->>'demo_built_at')::timestamptz,happened) else demo_built_at end,
    status = case when stage::text = 'do_not_contact' then 'not_interested'
      when newer and requested_status is not null then requested_status
      when newer and status = 'new' and is_contact then 'contacted'
      else status end,
    last_contact_at = case when is_contact and newer then happened else last_contact_at end,
    next_follow_up_due = case
      when newer and is_contact and d = 'outbound' and stage::text <> 'do_not_contact'
        and coalesce(requested_status,status) not in ('not_interested','closed_won','closed_lost') then
        coalesce((payload->>'next_follow_up_due')::date, (happened at time zone 'America/New_York')::date + 3)
      when newer and payload ? 'next_follow_up_due' and stage::text <> 'do_not_contact'
        and coalesce(requested_status,status) not in ('not_interested','closed_won','closed_lost') then (payload->>'next_follow_up_due')::date
      else next_follow_up_due end
  where id = p.id;
  insert into public.interactions(prospect_id,prospect_name,occurred_at,channel,direction,subject,content,actor,external_id,external_url,dedupe_key)
    values (p.id,p.company,happened,c,d,payload->>'subject',payload->>'content',sender,
      payload->>'external_id',payload->>'external_url',event_key) returning * into i;
  return jsonb_build_object('interaction_id',i.id,'prospect_id',p.id,'duplicate',false);
end $$;

create or replace function public.ops_update_sales_prospect(prospect uuid, operation text, next_value text default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  p public.prospects%rowtype;
  due date;
begin
  select * into strict p from public.prospects where id = prospect for update;
  perform set_config('ops.sales_actor','Samuel · Sales Desk',true);
  if operation = 'status' then
    if p.stage::text = 'do_not_contact' and next_value <> 'not_interested' then
      raise exception using errcode = '22023', message = 'Remove do-not-contact in the legacy workflow first';
    end if;
    update public.prospects set status = next_value where id = prospect;
    return;
  elsif operation = 'done' then
    if p.next_follow_up_due is null then return; end if;
    due := null;
  elsif operation = 'snooze' then
    if next_value::integer not in (1,3,7) then raise exception using errcode = '22023', message = 'Invalid snooze'; end if;
    if p.next_follow_up_due is null then return; end if;
    due := greatest(p.next_follow_up_due, (now() at time zone 'America/New_York')::date) + next_value::integer;
  elsif operation = 'schedule' then
    due := next_value::date;
  else
    raise exception using errcode = '22023', message = 'Invalid operation';
  end if;
  update public.prospects set next_follow_up_due = due where id = prospect;
  insert into public.interactions(prospect_id,prospect_name,channel,direction,subject,content,actor)
    values (p.id,p.company,'follow_up','internal',
      case operation when 'done' then 'Follow-up completed' when 'snooze' then 'Follow-up snoozed' else 'Follow-up scheduled' end,
      case when due is null then null else 'Due ' || due::text end,'Samuel · Sales Desk');
end $$;
revoke all on function public.ops_ingest_interaction(jsonb), public.ops_update_sales_prospect(uuid,text,text) from public, anon, authenticated;
grant execute on function public.ops_ingest_interaction(jsonb), public.ops_update_sales_prospect(uuid,text,text) to service_role;

-- Observe legacy send records only when they actually acquire a sent timestamp.
-- This does not send anything or treat pending/approved drafts as sent.
create or replace function public.ops_log_legacy_send() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  p public.prospects%rowtype;
  medium text;
begin
  if new.status::text <> 'sent' or new.sent_at is null or new.prospect_id is null then return new; end if;
  if TG_OP = 'UPDATE' and old.status::text = 'sent' and old.sent_at is not null then return new; end if;
  select * into p from public.prospects where id = new.prospect_id for update;
  if not found then return new; end if;
  medium := case lower(new.channel::text)
    when 'email' then 'email' when 'sms' then 'sms' when 'text' then 'sms'
    when 'call' then 'call' when 'phone' then 'call' else 'dm' end;
  insert into public.interactions(occurred_at,prospect_id,prospect_name,channel,direction,subject,content,actor,external_id,dedupe_key)
    values(new.sent_at,p.id,p.company,medium,'outbound',new.subject,new.body,'Ops Hub · legacy outreach',new.id::text,'outreach:' || new.id::text)
    on conflict (dedupe_key) do nothing;
  if FOUND then
    perform set_config('ops.sales_actor','Ops Hub · legacy outreach',true);
    update public.prospects set status = case when status = 'new' and stage::text <> 'do_not_contact' then 'contacted' else status end,
      last_contact_at = new.sent_at,
      next_follow_up_due = case when stage::text <> 'do_not_contact' and status not in ('not_interested','closed_won','closed_lost')
        then coalesce(next_follow_up_due,(new.sent_at at time zone 'America/New_York')::date + 3) else next_follow_up_due end
    where id=p.id and (last_contact_at is null or last_contact_at <= new.sent_at);
  end if;
  return new;
end $$;
drop trigger if exists ops_log_legacy_send on public.outreach_messages;
create trigger ops_log_legacy_send after insert or update of status, sent_at on public.outreach_messages
  for each row execute function public.ops_log_legacy_send();

create or replace function public.ops_available_segments() returns text[]
language sql stable security invoker set search_path = '' as $$
  select array_agg(distinct segment order by segment) from public.prospects where segment is not null
$$;
revoke all on function public.ops_available_segments() from public, anon, authenticated;
grant execute on function public.ops_available_segments() to service_role;

notify pgrst, 'reload schema';
commit;
