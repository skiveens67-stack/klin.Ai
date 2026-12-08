-- Review-only schema proposal. Apply to an isolated test database before production.
begin;
create table public.klin_brain_memories (
 user_id uuid not null references auth.users(id) on delete cascade,
 slot smallint not null check (slot between 1 and 3000),
 question text not null check (char_length(btrim(question)) between 1 and 300 and char_length(question)<=300),
 answer text not null check (char_length(btrim(answer)) between 1 and 1000 and char_length(answer)<=1000),
 created_at timestamptz not null default now(),
 primary key(user_id,slot)
);
alter table public.klin_brain_memories enable row level security;
revoke all on public.klin_brain_memories from public,anon,authenticated;
grant select,delete on public.klin_brain_memories to authenticated;
grant insert(user_id,slot,question,answer),update(question,answer) on public.klin_brain_memories to authenticated;
create policy memory_read on public.klin_brain_memories for select to authenticated using ((select auth.uid())=user_id);
create policy memory_insert on public.klin_brain_memories for insert to authenticated with check ((select auth.uid())=user_id);
create policy memory_update on public.klin_brain_memories for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy memory_delete on public.klin_brain_memories for delete to authenticated using ((select auth.uid())=user_id);
-- Subscription lookup is invoker-only; existing subscription RLS must remain intact.
create function public.klin_own_memory_limit() returns integer language sql stable security invoker set search_path='' as $$
 select greatest(100,coalesce(max(case s.plan_code
 when 'plus' then 200 when 'creator' then 300 when 'pro' then 400
 when 'galaxy' then 500 when 'family_fortress' then 600 when 'studio_pro' then 750
 when 'developer' then 1000 when 'merchant_enterprise' then 1000
 when 'ultimate' then 1500 when 'business' then 2000 when 'enterprise' then 3000
 else 100 end),100))::integer
 from public.subscriptions s
 where s.user_id=(select auth.uid()) and s.status in ('active','trialing')
 and s.current_period_end>now()
$$;
revoke all on function public.klin_own_memory_limit() from public,anon;
grant execute on function public.klin_own_memory_limit() to authenticated;
-- Serialize inserts for each account, including direct API inserts. Existing
-- memories remain readable/editable/deletable even after a downgrade.
create function public.klin_check_memory_insert() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or new.user_id<>auth.uid() then
  raise exception 'Memory owner required' using errcode='42501';
 end if;
 if current_setting('transaction_isolation')<>'read committed' then
  raise exception 'Memory requires read committed' using errcode='40001';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('klin-memory:'||new.user_id::text,0));
 if (select count(*) from public.klin_brain_memories where user_id=new.user_id)>=public.klin_own_memory_limit() then
  raise exception 'Memory allowance full' using errcode='P0001';
 end if;
 return new;
end $$;
revoke all on function public.klin_check_memory_insert() from public,anon;
grant execute on function public.klin_check_memory_insert() to authenticated;
create trigger klin_memory_insert_limit before insert on public.klin_brain_memories for each row execute function public.klin_check_memory_insert();
-- Fixed 3000-slot ceiling for the preview. No Infinite entitlement until approved.
-- No public read access or cross-account sharing.
-- No provider calls, implicit training, embedding generation or privileged RPC.
-- Test distinct authenticated synthetic users, anon denial, concurrent insertion,
-- slot bounds, update/delete and persistence across sessions before activation.
rollback;
