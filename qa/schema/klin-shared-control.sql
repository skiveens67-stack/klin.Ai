-- Proposed control-plane schema; disposable database only until reviewed migration.
begin;
create table public.klin_task_controls_v3(
 id uuid primary key, owner_id uuid not null references auth.users(id) on delete cascade,
 description text not null check(char_length(btrim(description)) between 1 and 2000),
 duration_seconds integer not null check(duration_seconds between 60 and 259200),
 state text not null default 'draft' check(state in ('draft','running','paused','expired','cancelled','completed')),
 started_at timestamptz, deadline timestamptz, revision bigint not null default 1 check(revision>=1),
 checkpoint_hash text check(checkpoint_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default clock_timestamp(),
 check((started_at is null and deadline is null and state in ('draft','cancelled')) or
 (started_at is not null and deadline is not null and deadline>started_at and deadline<=started_at+interval '72 hours' and state<>'draft'))
);
alter table public.klin_task_controls_v3 enable row level security;
revoke all on public.klin_task_controls_v3 from public,anon,authenticated,service_role;
grant select,insert,update on public.klin_task_controls_v3 to service_role;
create index klin_task_controls_owner on public.klin_task_controls_v3(owner_id,created_at desc);
-- Service-only worker contract. User-facing route cannot start execution.
create function public.klin_task_start_v3(p_owner uuid,p_id uuid,p_revision bigint) returns boolean
language plpgsql security invoker set search_path='' as $$
declare n integer; t timestamptz;
begin
 perform 1 from public.klin_task_controls_v3 where owner_id=p_owner and id=p_id and revision=p_revision and state='draft' for update;
 if not found then return false;end if;
 t=clock_timestamp();
 update public.klin_task_controls_v3 set state='running',started_at=t,deadline=t+make_interval(secs=>duration_seconds),revision=revision+1 where id=p_id and owner_id=p_owner;
 get diagnostics n=row_count;return n=1;
end;$$;
create function public.klin_task_control_v3(p_owner uuid,p_id uuid,p_revision bigint,p_action text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare r public.klin_task_controls_v3%rowtype; t timestamptz;
begin
 select * into r from public.klin_task_controls_v3 where owner_id=p_owner and id=p_id for update;
 if not found or r.revision<>p_revision then return false;end if;
 t=clock_timestamp();
 if r.state in ('running','paused') and t>=r.deadline then
 update public.klin_task_controls_v3 set state='expired',revision=revision+1 where id=p_id;return false;
 end if;
 if (p_action='pause' and r.state='running') or (p_action='resume' and r.state='paused') or (p_action='cancel' and r.state in ('draft','running','paused')) then
 update public.klin_task_controls_v3 set state=case p_action when 'pause' then 'paused' when 'resume' then 'running' else 'cancelled' end,revision=revision+1 where id=p_id;return true;
 end if;
 return false;
end;$$;
create function public.klin_task_checkpoint_v3(p_owner uuid,p_id uuid,p_revision bigint,p_hash text,p_complete boolean) returns boolean
language plpgsql security invoker set search_path='' as $$
declare r public.klin_task_controls_v3%rowtype;
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_complete is null then return false;end if;
 select * into r from public.klin_task_controls_v3 where id=p_id and owner_id=p_owner for update;
 if not found or r.revision<>p_revision or r.state<>'running' then return false;end if;
 if clock_timestamp()>=r.deadline then update public.klin_task_controls_v3 set state='expired',revision=revision+1 where id=p_id;return false;end if;
 update public.klin_task_controls_v3 set checkpoint_hash=p_hash,state=case when p_complete then 'completed' else 'running' end,revision=revision+1 where id=p_id;return true;
end;$$;
revoke all on function public.klin_task_start_v3(uuid,uuid,bigint),public.klin_task_control_v3(uuid,uuid,bigint,text),public.klin_task_checkpoint_v3(uuid,uuid,bigint,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.klin_task_start_v3(uuid,uuid,bigint),public.klin_task_control_v3(uuid,uuid,bigint,text),public.klin_task_checkpoint_v3(uuid,uuid,bigint,text,boolean) to service_role;
-- Config drafts only. No memory, external credentials, model execution or financial entitlement.
create table public.klin_personal_drafts_v3(
 id uuid primary key, owner_id uuid not null references auth.users(id) on delete cascade,
 config jsonb not null check(jsonb_typeof(config)='object' and octet_length(config::text)<=16384),
 revision bigint not null default 1 check(revision>=1),
 updated_at timestamptz not null default clock_timestamp()
);
alter table public.klin_personal_drafts_v3 enable row level security;
revoke all on public.klin_personal_drafts_v3 from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.klin_personal_drafts_v3 to service_role;
create index klin_personal_drafts_owner on public.klin_personal_drafts_v3(owner_id,updated_at desc);
commit;
