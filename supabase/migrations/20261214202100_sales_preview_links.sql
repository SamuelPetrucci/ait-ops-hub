-- Previously listed public preview sites. No outreach records or contact data.
begin;
with published(company, url, built_at, project) as (values
  ('Marchal Handyman','https://ait-preview-marchal-handyman.vercel.app','2026-12-13T06:50:55.034Z','prj_ZIN8ryHltXVHTTcQFHGngUBPLAWq'),
  ('McClure Construction','https://ait-preview-mcclure-construction.vercel.app','2026-12-13T06:50:58.708Z','prj_VFYkpFVNFzGo1cVexlVj5lgSXxrE'),
  ('Advanced Construction LLC','https://ait-preview-advanced-construction.vercel.app','2026-12-13T18:16:21.968Z','prj_DGAat6LYY6TpB5SBH2sBAC4mjxU2'),
  ('Thomas Remodeling','https://ait-preview-thomas-remodeling.vercel.app','2026-12-13T06:51:02.085Z','prj_g3BujbJL2MPcPOCWDpA7x0oMGVUf'),
  ('Tidal Build LLC','https://ait-preview-tidal-build.vercel.app','2026-12-13T18:15:34.446Z','prj_9YImz9yHLbs7vogIROx5iC1rZkUL'),
  ('Jem Builders Inc','https://ait-preview-jem-builders.vercel.app','2026-12-13T17:42:20.294Z','prj_xNBHAFAOLdhvDFcaRZXqrKWZzybL'),
  ('ICOR Building & Remodeling','https://ait-preview-icor-building.vercel.app','2026-12-13T18:17:48.533Z','prj_xwVrscAaqGBXRUaHmkExgECZhz3l')
), matches as (
  select distinct on (p.id) p.id, published.url, published.built_at, published.project
  from published join public.prospects p on
    regexp_replace(lower(p.company), '[^a-z0-9]+', '', 'g') =
      regexp_replace(lower(published.company), '[^a-z0-9]+', '', 'g')
  order by p.id, published.company
)
update public.prospects p set
  demo_url=coalesce(p.demo_url,m.url),
  demo_built_at=case when p.demo_url is null or p.demo_url=m.url then coalesce(p.demo_built_at,m.built_at::timestamptz) else p.demo_built_at end,
  demo_vercel_project=case when p.demo_url is null or p.demo_url=m.url then coalesce(p.demo_vercel_project,m.project) else p.demo_vercel_project end,
  segment=coalesce(p.segment,'builder')
from matches m where p.id=m.id;
commit;
