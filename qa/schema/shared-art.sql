begin;
create table public.klin_shared_art(
 id uuid primary key default gen_random_uuid(),
 source_user_id uuid not null references auth.users(id) on delete cascade,
 source_image_id uuid not null unique references public.klin_media_generations(id) on delete cascade,
 title text not null check(char_length(title) between 1 and 100),
 reviewed_at timestamptz not null default now(),
 revoked_at timestamptz
);
alter table public.klin_shared_art enable row level security;
revoke all on public.klin_shared_art from public,anon,authenticated,service_role;
grant select,insert on public.klin_shared_art to service_role;
grant update(revoked_at) on public.klin_shared_art to service_role;
commit;
