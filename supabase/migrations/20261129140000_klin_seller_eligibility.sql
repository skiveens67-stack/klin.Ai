create table public.klin_seller_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 business_name text not null check(char_length(business_name) between 2 and 160),
 country text not null check(country ~ '^[A-Z]{2}$'),
 business_type text not null check(business_type in ('sole_proprietor','llc','corporation','partnership','other')),
 business_status text not null default 'pending' check(business_status in ('pending','verified','rejected','suspended')),
 identity_status text not null default 'unverified' check(identity_status in ('unverified','pending','verified_adult','ineligible','failed')),
 identity_session_id text unique,
 identity_verified_at timestamptz,
 created_at timestamptz not null default now(),
 check(identity_status <> 'verified_adult' or (identity_session_id is not null and identity_verified_at is not null))
);
alter table public.klin_seller_profiles enable row level security;
revoke all on public.klin_seller_profiles from public,anon,authenticated;
grant select on public.klin_seller_profiles to authenticated;
grant all on public.klin_seller_profiles to service_role;
create policy klin_seller_profile_read on public.klin_seller_profiles for select to authenticated using ((select auth.uid())=user_id);
create policy marketplace_verified_seller_insert on public.marketplace_listings as restrictive for insert to authenticated
with check (exists(select 1 from public.klin_seller_profiles s where s.user_id=seller_user_id and s.business_status='verified' and s.identity_status='verified_adult'));
create policy marketplace_verified_seller_update on public.marketplace_listings as restrictive for update to authenticated
with check (status='closed' or exists(select 1 from public.klin_seller_profiles s where s.user_id=seller_user_id and s.business_status='verified' and s.identity_status='verified_adult'));
create function public.enforce_klin_seller_eligibility() returns trigger language plpgsql set search_path=public as $$
begin
 if new.status <> 'closed' and not exists(select 1 from public.klin_seller_profiles s where s.user_id=new.seller_user_id and s.business_status='verified' and s.identity_status='verified_adult') then
 raise exception 'Verified adult business seller required';
 end if;
 return new;
end; $$;
revoke all on function public.enforce_klin_seller_eligibility() from public,anon,authenticated;
create trigger klin_seller_eligibility before insert or update of status,seller_user_id on public.marketplace_listings for each row execute function public.enforce_klin_seller_eligibility();
