-- Pending schema, not applied to hosted or production databases.
-- Trusted backend only. Test in disposable Postgres before approving a migration.
begin;
create table public.klin_creator_groups_v2(
 id text primary key check(id ~ '^[a-f0-9]{32}$'),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check(char_length(name) between 3 and 80),
 category text not null check(category in ('website','app','game')),
 salt text not null check(salt ~ '^[a-f0-9]{32}$'),
 password_digest text not null check(password_digest ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now()
);
create table public.klin_creator_members_v2(
 group_id text not null references public.klin_creator_groups_v2(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check(role in ('owner','editor','viewer')),
 status text not null check(status in ('pending','active','denied')),
 created_at timestamptz not null default now(),
 primary key(group_id,user_id)
);
create table public.klin_group_join_attempts_v2(
 user_id uuid not null references auth.users(id) on delete cascade,
 attempted_at timestamptz not null default now()
);
create index klin_group_attempts_v2_idx on public.klin_group_join_attempts_v2(user_id,attempted_at);
create function public.klin_create_group_v2(p_id text,p_owner uuid,p_name text,p_category text,p_salt text,p_digest text) returns text
language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,714));
 if (select count(*) from public.klin_creator_groups_v2 where owner_id=p_owner)>=20 then raise exception 'Group limit reached';end if;
 insert into public.klin_creator_groups_v2(id,owner_id,name,category,salt,password_digest) values(p_id,p_owner,p_name,p_category,p_salt,p_digest);
 insert into public.klin_creator_members_v2(group_id,user_id,role,status) values(p_id,p_owner,'owner','active');
 return p_id;
end;$$;
create function public.klin_group_join_limit_v2(p_user uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,715));
 delete from public.klin_group_join_attempts_v2 where user_id=p_user and attempted_at<now()-interval '1 hour';
 if (select count(*) from public.klin_group_join_attempts_v2 where user_id=p_user)>=10 then return false;end if;
 insert into public.klin_group_join_attempts_v2(user_id) values(p_user);
 return true;
end;$$;
create table public.klin_identity_attestations_v2(
 user_id uuid primary key references auth.users(id) on delete cascade,
 provider_session_id text not null unique,
 person_key text check(person_key is null or person_key ~ '^[a-zA-Z0-9_-]{1,128}$'),
 status text not null check(status in ('pending','verified','failed','expired')),
 adult boolean not null default false,
 business_verified boolean not null default false,
 verified_at timestamptz not null,
 expires_at timestamptz not null check(expires_at>verified_at)
);
-- person_key is a stable opaque identity-provider pseudonym shared across duplicate accounts.
create table public.klin_charity_slate_v2(
 election_year integer not null check(election_year between 2026 and 9999),
 charity_id text not null check(charity_id ~ '^[a-zA-Z0-9_-]{1,128}$'),
 name text not null check(char_length(name) between 1 and 150),
 category text not null check(category in ('homeless','animal','children')),
 draw_order integer not null check(draw_order between 0 and 29),
 verified boolean not null check(verified),
 primary key(election_year,charity_id),
 unique(election_year,draw_order)
);
create table public.klin_charity_ballots_v2(
 election_year integer not null,
 person_key text not null,
 vote_day date not null,
 charity_id text not null,
 created_at timestamptz not null default now(),
 primary key(election_year,person_key,vote_day),
 foreign key(election_year,charity_id) references public.klin_charity_slate_v2(election_year,charity_id)
);
create function public.klin_cast_charity_vote_v2(p_user uuid,p_charity text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare d date:=(now() at time zone 'America/New_York')::date; y integer:=extract(year from d); k text; n integer;
begin
 if extract(month from d)<>12 or extract(day from d)<22 then return false;end if;
 select person_key into k from public.klin_identity_attestations_v2 where user_id=p_user and status='verified' and verified_at<=now() and expires_at>now() for share;
 if k is null then return false;end if;
 if (select count(*) from public.klin_charity_slate_v2 where election_year=y)<>30 or
    exists(select 1 from (values('homeless'),('animal'),('children')) as c(category) where (select count(*) from public.klin_charity_slate_v2 s where s.election_year=y and s.category=c.category)<>10)
    or not exists(select 1 from public.klin_charity_slate_v2 where election_year=y and charity_id=p_charity) then return false;end if;
 insert into public.klin_charity_ballots_v2(election_year,person_key,vote_day,charity_id) values(y,k,d,p_charity) on conflict do nothing;
 get diagnostics n=row_count;return n=1;
end;$$;
create function public.klin_charity_rankings_v2(p_year integer,p_cutoff date) returns table(charity_id text,name text,category text,draw_order integer,votes bigint)
language sql stable security invoker set search_path='' as $$
 select s.charity_id,s.name,s.category,s.draw_order,count(b.charity_id) from public.klin_charity_slate_v2 s left join public.klin_charity_ballots_v2 b on b.election_year=s.election_year and b.charity_id=s.charity_id and b.vote_day<=p_cutoff where s.election_year=p_year group by s.charity_id,s.name,s.category,s.draw_order order by count(b.charity_id) desc,s.draw_order;
$$;
alter table public.klin_creator_groups_v2 enable row level security;
alter table public.klin_creator_members_v2 enable row level security;
alter table public.klin_group_join_attempts_v2 enable row level security;
alter table public.klin_identity_attestations_v2 enable row level security;
alter table public.klin_charity_slate_v2 enable row level security;
alter table public.klin_charity_ballots_v2 enable row level security;
revoke all on public.klin_creator_groups_v2,public.klin_creator_members_v2,public.klin_group_join_attempts_v2,public.klin_identity_attestations_v2,public.klin_charity_slate_v2,public.klin_charity_ballots_v2 from public,anon,authenticated,service_role;
grant select,insert on public.klin_creator_groups_v2 to service_role;
grant select,insert,update on public.klin_creator_members_v2 to service_role;
grant select,insert,delete on public.klin_group_join_attempts_v2 to service_role;
grant select on public.klin_identity_attestations_v2,public.klin_charity_slate_v2 to service_role;
grant select,insert on public.klin_charity_ballots_v2 to service_role;
revoke all on function public.klin_create_group_v2(text,uuid,text,text,text,text),public.klin_group_join_limit_v2(uuid),public.klin_cast_charity_vote_v2(uuid,text),public.klin_charity_rankings_v2(integer,date) from public,anon,authenticated,service_role;
grant execute on function public.klin_create_group_v2(text,uuid,text,text,text,text),public.klin_group_join_limit_v2(uuid),public.klin_cast_charity_vote_v2(uuid,text),public.klin_charity_rankings_v2(integer,date) to service_role;
-- New chat-scoped credentials. No reactivation of retired global plugins.
create table public.klin_chat_plugin_v2(
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 conversation_id uuid not null references public.conversations(id) on delete cascade,
 provider text not null check(provider='github'),
 envelope jsonb,
 revoked_at timestamptz,
 last_test_at timestamptz,
 created_at timestamptz not null default now(),
 check ((revoked_at is null and envelope is not null) or (revoked_at is not null and envelope is null))
);
create unique index klin_chat_plugin_one_active_v2 on public.klin_chat_plugin_v2(owner_id,conversation_id,provider) where revoked_at is null;
alter table public.klin_chat_plugin_v2 enable row level security;
revoke all on public.klin_chat_plugin_v2 from public,anon,authenticated,service_role;
grant select,insert,update on public.klin_chat_plugin_v2 to service_role;
commit;
