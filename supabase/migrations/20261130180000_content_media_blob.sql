-- Keep the previous Supabase Storage URL so scheduled Buffer posts can be
-- checked before those objects are deleted. thumbnail_url is a Blob poster.
alter table public.content_queue add column if not exists legacy_video_url text;
alter table public.content_queue add column if not exists thumbnail_url text;

comment on column public.content_queue.legacy_video_url is
  'Previous public Supabase Storage URL. Do not delete that object while a scheduled Buffer post still uses it.';

comment on column public.content_queue.thumbnail_url is
  'Public Vercel Blob poster. Lists render this image instead of the video file.';
