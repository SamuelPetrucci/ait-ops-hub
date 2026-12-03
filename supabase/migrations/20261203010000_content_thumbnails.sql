-- Optional poster for list/grid thumbs. Library captures frames client-side when empty.
alter table public.content_queue add column if not exists thumbnail_url text;
alter table public.content_queue add column if not exists legacy_video_url text;

comment on column public.content_queue.thumbnail_url is
  'Public poster image URL. Prefer this in list thumbs instead of loading the video file.';

comment on column public.content_queue.legacy_video_url is
  'Previous Storage URL kept when media moves to Blob or another host.';
