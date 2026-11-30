create table public.klin_tv_titles (
 id uuid primary key default gen_random_uuid(),
 owner_user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(char_length(title) between 1 and 120),
 format text not null check(format in ('anime','series','movie','short')),
 synopsis text not null default '' check(char_length(synopsis)<=4000),
 episode integer not null default 1 check(episode between 1 and 9999),
 asset_id uuid references public.media_assets(id) on delete cascade,
 status text not null default 'draft' check(status in ('draft','pending','published','rejected','withdrawn')),
 created_at timestamptz not null default now(),
 check(status not in ('pending','published') or asset_id is not null)
);
create index klin_tv_owner_idx on public.klin_tv_titles(owner_user_id);
create index klin_tv_asset_idx on public.klin_tv_titles(asset_id);
create index klin_tv_feed_idx on public.klin_tv_titles(status,created_at desc);
alter table public.klin_tv_titles enable row level security;
revoke all on public.klin_tv_titles from public, anon, authenticated;
grant all on public.klin_tv_titles to service_role;
