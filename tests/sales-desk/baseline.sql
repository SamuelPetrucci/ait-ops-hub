-- Disposable test database only: stand-ins for the already existing Ops tables.
create role anon;
create role authenticated;
create role service_role bypassrls;
create or replace function public.is_owner() returns boolean language sql as
$$ select current_setting('test.is_owner',true) is not distinct from 'yes' $$;

create table prospects (
  id uuid primary key default gen_random_uuid(),
  company text not null, contact text, website text, city text, region text, industry text,
  stage text not null default 'researched', deal_owner text, discovery_source text,
  next_follow_up_due date, last_contact_at timestamptz,
  created_at timestamptz not null default now(), lat double precision, lng double precision,
  miles_from_home numeric, drive_minutes numeric, route_id text, visit_order integer,
  visit_opener text, primary_opportunity text, proposed_service text, notes text, lead_score integer
);
create table outreach_messages (
  id uuid primary key default gen_random_uuid(), prospect_id uuid references prospects(id),
  subject text, body text, channel text, status text, sent_at timestamptz,
  created_at timestamptz not null default now()
);
create table applications (id integer primary key, notes text);
insert into applications values (1,'must not change');
create table tasks (id uuid primary key default gen_random_uuid(), title text, status text, assigned_agent text, due_date date, prospect_id uuid, created_at timestamptz default now());
create table agents (id uuid primary key default gen_random_uuid(), name text, status text, last_active_at timestamptz, role text);
create table activities (id uuid primary key default gen_random_uuid(), actor text, action text, entity_type text, created_at timestamptz default now());
create table sms_messages (id uuid primary key default gen_random_uuid(), direction text, created_at timestamptz default now());
create table sales_routes (id uuid primary key default gen_random_uuid(), created_at timestamptz default now());
grant select,insert,update,delete on prospects,outreach_messages to service_role,authenticated;
