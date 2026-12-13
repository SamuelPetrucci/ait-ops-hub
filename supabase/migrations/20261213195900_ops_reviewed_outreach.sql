-- Owner-approved one-to-one mail. No privileges, tables, or automations are changed elsewhere.
begin;
create table public.ops_reviewed_outreach (
  id uuid primary key,
  envelope_hash text not null unique check (envelope_hash ~ '^[0-9a-f]{64}$'),
  recipient text not null check (char_length(recipient) between 3 and 254),
  sender text not null,
  subject text not null,
  body text not null,
  permission_note text not null check (char_length(permission_note) between 10 and 400),
  created_at timestamptz not null default now(),
  status text not null default 'sending' check (status in ('sending','accepted','failed','uncertain')),
  accepted_at timestamptz,
  provider_id text
);
create index ops_reviewed_outreach_created_idx on public.ops_reviewed_outreach(created_at desc);
-- Prevent an edited draft from bypassing an in-progress or uncertain attempt.
create unique index ops_reviewed_outreach_unresolved_recipient_idx
  on public.ops_reviewed_outreach(recipient) where status in ('sending','uncertain');
create table public.ops_outreach_suppression (
  recipient text primary key check (recipient = lower(btrim(recipient))),
  created_at timestamptz not null default now()
);
alter table public.ops_reviewed_outreach enable row level security;
alter table public.ops_reviewed_outreach force row level security;
alter table public.ops_outreach_suppression enable row level security;
alter table public.ops_outreach_suppression force row level security;
create policy owner_read on public.ops_reviewed_outreach for select to authenticated using (public.is_owner());
create policy owner_read on public.ops_outreach_suppression for select to authenticated using (public.is_owner());
revoke all on public.ops_reviewed_outreach,public.ops_outreach_suppression from public,anon,authenticated;
grant select on public.ops_reviewed_outreach,public.ops_outreach_suppression to authenticated;
grant select,insert,update on public.ops_reviewed_outreach to service_role;
grant select,insert,update on public.ops_outreach_suppression to service_role;
commit;
