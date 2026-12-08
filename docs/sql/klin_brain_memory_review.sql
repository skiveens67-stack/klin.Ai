-- Review-only schema proposal. Apply to an isolated test database before production.
begin;
create table public.klin_brain_memories (
 user_id uuid not null references auth.users(id) on delete cascade,
 slot smallint not null check (slot between 1 and 100),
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
-- The fixed slot range and primary key enforce at most 100 memories per account,
-- even with concurrent writes. No public read access or cross-account sharing.
-- No provider calls, implicit training, embedding generation or privileged RPC.
-- Test distinct authenticated synthetic users, anon denial, concurrent insertion,
-- slot bounds, update/delete and persistence across sessions before activation.
rollback;
