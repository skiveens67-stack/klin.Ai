create table public.klin_profile_media (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 storage_path text not null unique,
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp','video/mp4','video/webm')),
 status text not null default 'pending' check(status in ('pending','approved','rejected','withdrawn')),
 reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz,
 reason text,
 created_at timestamptz not null default now()
);
create index klin_profile_media_owner_idx on public.klin_profile_media(user_id,created_at desc);
create index klin_profile_media_queue_idx on public.klin_profile_media(status,created_at);
alter table public.klin_profile_media enable row level security;
revoke all on public.klin_profile_media from public,anon,authenticated;
grant all on public.klin_profile_media to service_role;
