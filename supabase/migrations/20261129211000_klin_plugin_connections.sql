create table public.klin_plugin_connections(user_id uuid not null references auth.users(id) on delete cascade,provider text not null check(provider='resend'),sender text not null,encrypted_key text not null,created_at timestamptz not null default now(),primary key(user_id,provider));
create table public.klin_plugin_sends(user_id uuid not null references auth.users(id) on delete cascade,id uuid not null,created_at timestamptz not null default now(),status text not null default 'pending' check(status in ('pending','accepted','failed','unknown')),primary key(user_id,id));
alter table public.klin_plugin_connections enable row level security;
alter table public.klin_plugin_sends enable row level security;
revoke all on public.klin_plugin_connections,public.klin_plugin_sends from public,anon,authenticated;
grant all on public.klin_plugin_connections,public.klin_plugin_sends to service_role;
create function public.klin_reserve_plugin_send(p_user uuid,p_id uuid) returns boolean language plpgsql security invoker set search_path=public as $$
declare affected integer;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,42));
 if (select count(*) from public.klin_plugin_sends where user_id=p_user and created_at>now()-interval '24 hours')>=10 then return false; end if;
 insert into public.klin_plugin_sends(user_id,id) values(p_user,p_id) on conflict do nothing;
 get diagnostics affected=row_count;
 return affected=1;
end;$$;
revoke all on function public.klin_reserve_plugin_send(uuid,uuid) from public,anon,authenticated;
grant execute on function public.klin_reserve_plugin_send(uuid,uuid) to service_role;