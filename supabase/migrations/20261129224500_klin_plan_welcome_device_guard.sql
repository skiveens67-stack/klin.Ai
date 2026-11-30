create table public.klin_bonus_devices(device_hash text primary key check(device_hash ~ '^[a-f0-9]{64}$'),first_user_id uuid not null,created_at timestamptz not null default now());
create table public.klin_plan_welcome_grants(user_id uuid not null,plan_code text not null,gems integer not null check(gems>=0),claimed_at timestamptz not null default now(),primary key(user_id,plan_code));
alter table public.klin_bonus_devices enable row level security;
alter table public.klin_plan_welcome_grants enable row level security;
revoke all on public.klin_bonus_devices,public.klin_plan_welcome_grants from public,anon,authenticated;
grant select,insert on public.klin_bonus_devices,public.klin_plan_welcome_grants to service_role;
insert into public.klin_plan_welcome_grants(user_id,plan_code,gems,claimed_at)
select g.user_id,'free',coalesce((select t.delta_gems::integer from public.wallet_transactions t where t.user_id=g.user_id and t.idempotency_key='klin:free:welcome:v1' limit 1),150),g.welcome_at from public.klin_free_gem_grants g where g.welcome_at is not null on conflict do nothing;
alter function public.klin_claim_free_gems(uuid) rename to klin_claim_free_gems_legacy;
-- The old deployed app cannot issue a new welcome award without a device check.
create function public.klin_claim_free_gems(p_user uuid) returns bigint language plpgsql security invoker set search_path=public as $$
begin
 if not exists(select 1 from public.klin_free_gem_grants where user_id=p_user and welcome_at is not null) then return 0;end if;
 return public.klin_claim_free_gems_legacy(p_user);
end;$$;
create function public.klin_claim_plan_welcome(p_user uuid,p_device text) returns bigint language plpgsql security invoker set search_path=public as $$
declare owner_id uuid; plan record; award integer; total bigint:=0; eligible boolean; paid boolean;
begin
 if p_user is null or p_device is null or p_device !~ '^[a-f0-9]{64}$' then return 0;end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,941));
 insert into public.klin_bonus_devices(device_hash,first_user_id) values(p_device,p_user) on conflict do nothing;
 select first_user_id into owner_id from public.klin_bonus_devices where device_hash=p_device;
 eligible:=owner_id=p_user;
 select exists(select 1 from public.subscriptions where user_id=p_user and plan_code<>'free' and status in ('active','trialing') and (current_period_end is null or current_period_end>now())) into paid;
 if not paid then
  if not exists(select 1 from public.klin_plan_welcome_grants where user_id=p_user and plan_code='free') then
   if eligible then total:=public.klin_claim_free_gems_legacy(p_user);else
    -- Record the denied welcome permanently; the normal weekly allowance begins after seven days.
    insert into public.klin_free_gem_grants(user_id,welcome_at,next_weekly_at) values(p_user,now(),now()+interval '7 days') on conflict(user_id) do nothing;
   end if;
   insert into public.klin_plan_welcome_grants(user_id,plan_code,gems) values(p_user,'free',case when eligible then 150 else 0 end) on conflict do nothing;
  else total:=public.klin_claim_free_gems(p_user);end if;
 end if;
 -- Paid bonuses require an active live Stripe subscription with a server-validated price.
 for plan in select distinct plan_code from public.subscriptions where user_id=p_user and status='active' and provider='stripe' and provider_subscription_id is not null and metadata->>'klin_live_plan_verified'='true' and current_period_end>now() loop
  award:=case plan.plan_code when 'plus' then 300 when 'pro' then 600 when 'creator' then 450 when 'galaxy' then 750 when 'studio_pro' then 1200 when 'family_fortress' then 850 when 'developer' then 1800 when 'merchant_enterprise' then 1800 when 'ultimate' then 3000 when 'business' then 5000 when 'enterprise' then 5000 when 'builder_starter' then 500 when 'builder_pro' then 1000 when 'builder_business' then 2500 when 'klin_v6_ultra' then 300 else 0 end;
  if award>0 and not exists(select 1 from public.klin_plan_welcome_grants where user_id=p_user and plan_code=plan.plan_code) then
   if eligible then perform public.post_wallet_transaction(p_user,award,'promotion','klin:plan:welcome:'||plan.plan_code,'One-time plan welcome Gems',null,jsonb_build_object('wallet_bucket','subscription','plan_code',plan.plan_code));total:=total+award;end if;
   insert into public.klin_plan_welcome_grants(user_id,plan_code,gems) values(p_user,plan.plan_code,case when eligible then award else 0 end);
  end if;
 end loop;
 return total;
end;$$;
revoke all on function public.klin_claim_free_gems(uuid),public.klin_claim_plan_welcome(uuid,text),public.klin_claim_free_gems_legacy(uuid) from public,anon,authenticated;
grant execute on function public.klin_claim_free_gems(uuid),public.klin_claim_plan_welcome(uuid,text),public.klin_claim_free_gems_legacy(uuid) to service_role;