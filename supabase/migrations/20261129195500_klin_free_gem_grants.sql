create table public.klin_free_gem_grants (
 user_id uuid primary key references auth.users(id) on delete cascade,
 welcome_at timestamptz,
 next_weekly_at timestamptz
);
alter table public.klin_free_gem_grants enable row level security;
revoke all on public.klin_free_gem_grants from public,anon,authenticated;
grant all on public.klin_free_gem_grants to service_role;
create or replace function public.klin_claim_free_gems(p_user uuid)
returns bigint language plpgsql security invoker set search_path=public as $$
declare g public.klin_free_gem_grants; t timestamptz:=now(); paid_end timestamptz; due bigint; granted bigint:=0;
begin
 if not exists(select 1 from auth.users where id=p_user) then return 0; end if;
 if exists(select 1 from public.subscriptions where user_id=p_user and plan_code<>'free' and status in ('active','trialing') and (current_period_end is null or current_period_end>t)) then return 0; end if;
 insert into public.klin_free_gem_grants(user_id) values(p_user) on conflict do nothing;
 select * into g from public.klin_free_gem_grants where user_id=p_user for update;
 if g.welcome_at is null then
   perform public.post_wallet_transaction(p_user,500,'promotion','klin:free:welcome:v1','Free plan welcome Gems',null,jsonb_build_object('wallet_bucket','subscription'));
   update public.klin_free_gem_grants set welcome_at=t,next_weekly_at=t+interval '7 days' where user_id=p_user;
   return 500;
 end if;
 -- Avoid backfilling free awards for a previously recorded paid period.
 select max(current_period_end) into paid_end from public.subscriptions where user_id=p_user and plan_code<>'free' and provider_subscription_id is not null and current_period_end<=t and status in ('active','trialing','canceled','past_due');
 if paid_end is not null and paid_end+interval '7 days'>g.next_weekly_at then
  g.next_weekly_at:=paid_end+interval '7 days';
  update public.klin_free_gem_grants set next_weekly_at=g.next_weekly_at where user_id=p_user;
 end if;
 if g.next_weekly_at is not null and g.next_weekly_at<=t then
   due:=1+floor(extract(epoch from (t-g.next_weekly_at))/604800)::bigint;
   granted:=50*due;
   perform public.post_wallet_transaction(p_user,granted,'promotion','klin:free:weekly:'||extract(epoch from g.next_weekly_at)::bigint::text,'Free plan weekly Gems',null,jsonb_build_object('wallet_bucket','subscription','weeks',due));
   update public.klin_free_gem_grants set next_weekly_at=g.next_weekly_at+due*interval '7 days' where user_id=p_user;
 end if;
 return granted;
end;$$;
revoke all on function public.klin_claim_free_gems(uuid) from public,anon,authenticated;
grant execute on function public.klin_claim_free_gems(uuid) to service_role;
-- Ensure all existing free accounts get their one-time welcome grant.
do $$ declare u record; begin for u in select id from auth.users loop perform public.klin_claim_free_gems(u.id); end loop; end $$;
