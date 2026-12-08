-- Run only in a newly created disposable local PostgreSQL database as its owner.
-- Synthetic auth fixtures emulate the database identity claim, not the Auth API.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to authenticated,anon;
insert into auth.users values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
-- The runner copies the reviewed SQL and replaces its final rollback with commit
-- ONLY in the disposable database, so this checks the exact proposed table/policies.
\ir memory-schema-under-test.sql
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
insert into public.klin_brain_memories(user_id,slot,question,answer)
 values (auth.uid(),1,'Fictional town','Neral');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
do $$
begin
 if exists(select 1 from public.klin_brain_memories) then raise exception 'Cross-account read'; end if;
 update public.klin_brain_memories set answer='tampered' where slot=1;
 if found then raise exception 'Cross-account update'; end if;
 delete from public.klin_brain_memories where slot=1;
 if found then raise exception 'Cross-account delete'; end if;
 begin
  insert into public.klin_brain_memories(user_id,slot,question,answer) values ('11111111-1111-4111-8111-111111111111',2,'Other account','Invalid');
  raise exception 'Cross-account insert allowed';
 exception when insufficient_privilege then null; end;
end $$;
insert into public.klin_brain_memories(user_id,slot,question,answer) values (auth.uid(),1,'Color','Violet');
reset role;
set role anon;
do $$ begin
 begin
  perform 1 from public.klin_brain_memories;
  raise exception 'Anonymous access allowed';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$ begin
 if (select count(*) from public.klin_brain_memories where answer='Neral')<>1 then raise exception 'Memory not retained'; end if;
 begin
  insert into public.klin_brain_memories(user_id,slot,question,answer) values (auth.uid(),101,'Overflow','Invalid');
  raise exception 'Slot limit bypassed';
 exception when check_violation then null; end;
end $$;
update public.klin_brain_memories set answer='Neral City' where slot=1;
do $$ begin
 if not exists(select 1 from public.klin_brain_memories where slot=1 and answer='Neral City') then raise exception 'Edit failed'; end if;
end $$;
delete from public.klin_brain_memories where slot=1;
do $$ begin
 if exists(select 1 from public.klin_brain_memories) then raise exception 'Delete failed'; end if;
end $$;
reset role;
select 'MEMORY_RLS_SYNTHETIC_PASS' as result;
