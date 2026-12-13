-- Builder outreach is independent of the CRM. Do not apply to production before review.
begin;

create table public.builder_prospects (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  business_name text not null,
  town text not null,
  address text,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location_precision text not null check (location_precision in ('town','address')),
  preview_url text not null,
  screenshot_path text not null,
  pitch_track text not null check (pitch_track in ('weak_site','visualizer','in_between')),
  services text[] not null default '{}',
  email text not null,
  email_verified boolean not null default false,
  email_source text,
  phone text not null,
  hook text not null,
  evidence_notes text,
  software_score smallint check (software_score between 0 and 10),
  status text not null default 'not_sent' check (status in (
    'not_sent','emailed','form_submitted','called','visited','replied','meeting_booked','do_not_contact'
  )),
  next_action text not null default '' check (char_length(next_action) <= 400),
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.builder_prospect_activity (
  id uuid primary key default gen_random_uuid(),
  prospect_id text not null references public.builder_prospects (id) on delete cascade,
  kind text not null check (kind in ('outreach_update','note')),
  body text check (char_length(body) <= 2000),
  old_status text,
  new_status text,
  old_next_action text,
  new_next_action text,
  created_at timestamptz not null default now(),
  check ((kind = 'note' and nullif(btrim(body), '') is not null and old_status is null and new_status is null and old_next_action is null and new_next_action is null)
    or (kind = 'outreach_update' and body is null and old_status is not null and new_status is not null and old_next_action is not null and new_next_action is not null))
);

create index builder_prospect_activity_recent_idx on public.builder_prospect_activity (prospect_id, created_at desc, id desc);
alter table public.builder_prospects enable row level security;
alter table public.builder_prospects force row level security;
alter table public.builder_prospect_activity enable row level security;
alter table public.builder_prospect_activity force row level security;
create policy owner_read on public.builder_prospects for select to authenticated using (public.is_owner());
create policy owner_read on public.builder_prospect_activity for select to authenticated using (public.is_owner());
revoke all on table public.builder_prospects, public.builder_prospect_activity from public, anon, authenticated;
grant select on table public.builder_prospects, public.builder_prospect_activity to authenticated;
grant select, insert, update, delete on public.builder_prospects to service_role;
grant select, insert on public.builder_prospect_activity to service_role;

-- Transactional save: no status or next-action change without its history entry.
-- Revision check prevents a phone edit from silently replacing a newer edit.
create function public.save_builder_prospect(
  p_id text, p_revision integer, p_status text, p_next_action text, p_note text
) returns public.builder_prospects
language plpgsql security invoker set search_path = ''
as $$
declare
  prior public.builder_prospects;
  saved public.builder_prospects;
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into prior from public.builder_prospects where id = p_id for update;
  if not found then raise exception 'Prospect not found' using errcode = 'P0002'; end if;
  if prior.revision is distinct from p_revision then
    raise exception 'Prospect changed; reload before saving' using errcode = '40001';
  end if;
  if prior.status = p_status and prior.next_action = p_next_action and clean_note is null then return prior; end if;
  update public.builder_prospects set status = p_status, next_action = p_next_action,
    revision = revision + 1, updated_at = now()
    where id = p_id returning * into saved;
  if prior.status is distinct from saved.status or prior.next_action is distinct from saved.next_action then
    insert into public.builder_prospect_activity (prospect_id, kind, old_status, new_status, old_next_action, new_next_action)
      values (p_id, 'outreach_update', prior.status, saved.status, prior.next_action, saved.next_action);
  end if;
  if clean_note is not null then
    insert into public.builder_prospect_activity (prospect_id, kind, body) values (p_id, 'note', clean_note);
  end if;
  return saved;
end;
$$;
revoke all on function public.save_builder_prospect(text,integer,text,text,text) from public, anon, authenticated;
grant execute on function public.save_builder_prospect(text,integer,text,text,text) to service_role;

-- Address matches use Census geocoding. Town-level pins are deliberately approximate.
-- Evidence is supplied prospecting research, not a claim about verified revenue.
insert into public.builder_prospects (
  id, business_name, town, address, lat, lng, location_precision, pitch_track, services, email, email_verified, email_source, phone, hook, evidence_notes, software_score, preview_url, screenshot_path, status, next_action, revision
) values
  ('jem-builders', 'Jem Builders Inc', 'Mystic, CT', null, 41.3557, -71.9666, 'town', 'weak_site', array['New website', 'Build animation', 'Builder visualizer', 'Google Business Profile'], 'mark@jembuilders.com', true, null, '(860) 625-4028', 'Contact page has no form; the Google map on it is broken.', null, null, 'https://ait-preview-jem-builders.vercel.app', '/builder-previews/jem-builders.webp', 'not_sent', '', 0),
  ('advanced-construction', 'Advanced Construction LLC', 'Mystic, CT', '61 W Main St, Mystic, CT', 41.354184, -71.972429, 'address', 'weak_site', array['New website', 'Build animation', 'Builder visualizer', 'Google Business Profile', 'Custom software'], 'support@advconstruct.com', true, null, '(860) 536-7663', 'Buildertrend form with 9 required fields; mobile Lighthouse 43.', 'Hiring a lead carpenter and a PM; 16 employees on LinkedIn; active NHC license; Google 4.4 (50 reviews).', 7, 'https://ait-preview-advanced-construction.vercel.app', '/builder-previews/advanced-construction.webp', 'not_sent', '', 0),
  ('icor-building', 'ICOR Building & Remodeling', 'Groton, CT', '124 Fort Hill Rd Suite 1, Groton, CT', 41.34643, -72.027204, 'address', 'visualizer', array['Build animation', 'Builder visualizer', 'Website speed rebuild (optional)'], 'kenny@icorgc.com', false, null, '(860) 464-4581', 'Agency-run site; main image loads in 14.1 s on mobile vs 1.4 s on the preview.', 'Google 5.0 (71 reviews, latest Dec 5 2026); BBB accredited; HIC.0657218.', 6, 'https://ait-preview-icor-building.vercel.app', '/builder-previews/icor-building.webp', 'not_sent', '', 0),
  ('tidal-build', 'Tidal Build LLC', 'Mystic, CT', '48 West Main St, Mystic, CT', 41.3549, -71.9708, 'town', 'in_between', array['New website', 'Build animation', 'Builder visualizer'], 'info@tidal-build.com', false, 'Archived footer', '(860) 245-8480', 'No tap-to-call; mobile score 49.', '3 permits in 2025; HIC.0672376 (Apr 2026); Google 5.0 (5 reviews).', 4, 'https://ait-preview-tidal-build.vercel.app', '/builder-previews/tidal-build.webp', 'not_sent', '', 0)
on conflict (id) do nothing;

commit;
