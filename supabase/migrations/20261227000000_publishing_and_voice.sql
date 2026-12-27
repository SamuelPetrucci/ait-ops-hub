-- Direct publishing, per-post metrics and the voice receptionist.
-- RLS is on with no policies: only the server's service role can read or write.
create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  content_id uuid not null references public.content_queue (id) on delete cascade,
  platform text not null check (platform in ('youtube', 'instagram')),
  title text,
  caption text not null,
  scheduled_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'publishing', 'published', 'failed')),
  container_id text,
  external_id text,
  error text,
  published_at timestamptz
);
create index if not exists social_posts_due_idx on public.social_posts (status, scheduled_at);

create table if not exists public.social_metrics (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts (id) on delete cascade,
  captured_at timestamptz not null default now(),
  views bigint not null default 0,
  likes bigint not null default 0,
  comments bigint not null default 0
);
create index if not exists social_metrics_post_idx on public.social_metrics (post_id, captured_at desc);

create table if not exists public.voice_settings (
  id int primary key default 1 check (id = 1),
  business_name text not null default '',
  greeting text not null default '',
  hours text not null default '',
  forward_to text not null default '',
  questions text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.voice_calls (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  provider_call_id text unique,
  caller_name text,
  caller_phone text,
  summary text,
  outcome text,
  duration_seconds int
);

alter table public.social_posts enable row level security;
alter table public.social_metrics enable row level security;
alter table public.voice_settings enable row level security;
alter table public.voice_calls enable row level security;
