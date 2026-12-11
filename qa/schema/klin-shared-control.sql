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
 if not found or r.revision is distinct from p_revision then return false;end if;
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
 if not found or r.revision is distinct from p_revision or r.state<>'running' then return false;end if;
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
-- Serialized creation quotas. Limits are preview safeguards, not subscription entitlements.
create function public.klin_task_draft_v3(p_owner uuid,p_id uuid,p_description text,p_duration integer) returns setof public.klin_task_controls_v3
language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,2830));
 update public.klin_task_controls_v3 set state='expired',revision=revision+1 where owner_id=p_owner and state in ('running','paused') and deadline<=clock_timestamp();
 if (select count(*) from public.klin_task_controls_v3 where owner_id=p_owner and state in ('draft','running','paused'))>=20 or
 (select count(*) from public.klin_task_controls_v3 where owner_id=p_owner and created_at>=clock_timestamp()-interval '24 hours')>=40 then return;end if;
 return query insert into public.klin_task_controls_v3(id,owner_id,description,duration_seconds) values(p_id,p_owner,p_description,p_duration) on conflict(id) do nothing returning *;
end;$$;
create function public.klin_personal_draft_v3(p_owner uuid,p_id uuid,p_config jsonb) returns setof public.klin_personal_drafts_v3
language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,2830));
 if (select count(*) from public.klin_personal_drafts_v3 where owner_id=p_owner)>=20 then return;end if;
 return query insert into public.klin_personal_drafts_v3(id,owner_id,config) values(p_id,p_owner,p_config) on conflict(id) do nothing returning *;
end;$$;
-- Explicit owner-approved time only, no charge authorization. Approval never starts workers.
create table public.klin_task_time_approvals_v3(
 id uuid primary key,task_id uuid not null references public.klin_task_controls_v3(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,revision bigint not null,
 additional_seconds integer not null check(additional_seconds between 60 and 259200),
 approved_at timestamptz not null,expires_at timestamptz not null,consumed_at timestamptz,
 check(expires_at>approved_at and expires_at<=approved_at+interval '5 minutes')
);
alter table public.klin_task_time_approvals_v3 enable row level security;
revoke all on public.klin_task_time_approvals_v3 from public,anon,authenticated,service_role;
grant select,insert,update on public.klin_task_time_approvals_v3 to service_role;
create index klin_time_approval_revision on public.klin_task_time_approvals_v3(task_id,revision);
create function public.klin_task_approve_time_v3(p_owner uuid,p_id uuid,p_revision bigint,p_approval uuid,p_seconds integer) returns boolean
language plpgsql security invoker set search_path='' as $$
declare r public.klin_task_controls_v3%rowtype;t timestamptz;n integer;
begin
 if p_seconds is null or p_seconds not between 60 and 259200 then return false;end if;
 select * into r from public.klin_task_controls_v3 where owner_id=p_owner and id=p_id for update;
 if not found or r.revision is distinct from p_revision or r.state not in ('running','paused','expired') then return false;end if;
 t=clock_timestamp();
 if greatest(t,r.deadline)+make_interval(secs=>p_seconds)>r.started_at+interval '72 hours' then return false;end if;
 if exists(select 1 from public.klin_task_time_approvals_v3 where task_id=p_id and revision=p_revision and consumed_at is null and expires_at>t) then return false;end if;
 insert into public.klin_task_time_approvals_v3(id,task_id,owner_id,revision,additional_seconds,approved_at,expires_at)
 values(p_approval,p_id,p_owner,p_revision,p_seconds,t,t+interval '5 minutes') on conflict do nothing;
 get diagnostics n=row_count;return n=1;
end;$$;
-- Invoked only by trusted execution service after separate resource/budget authorization.
-- Time approval alone does not authorize charges or dispatch.
create function public.klin_task_apply_time_v3(p_owner uuid,p_id uuid,p_approval uuid,p_revision bigint) returns boolean
language plpgsql security invoker set search_path='' as $$
declare r public.klin_task_controls_v3%rowtype;a public.klin_task_time_approvals_v3%rowtype;t timestamptz;d timestamptz;
begin
 select * into r from public.klin_task_controls_v3 where owner_id=p_owner and id=p_id for update;
 if not found or r.revision is distinct from p_revision or r.state not in ('running','paused','expired') then return false;end if;
 select * into a from public.klin_task_time_approvals_v3 where id=p_approval and task_id=p_id and owner_id=p_owner and revision=p_revision for update;
 if not found or a.consumed_at is not null then return false;end if;
 t=clock_timestamp();if t>=a.expires_at then return false;end if;
 -- Deadline is fixed at approval, not silently extended by service delays.
 d=greatest(a.approved_at,r.deadline)+make_interval(secs=>a.additional_seconds);
 if d<=t then return false;end if;
 if d>r.started_at+interval '72 hours' then return false;end if;
 update public.klin_task_time_approvals_v3 set consumed_at=t where id=p_approval;
 -- Even with approved time, remain paused until a separate authorized resume.
 update public.klin_task_controls_v3 set deadline=d,state='paused',revision=revision+1 where id=p_id;
 return true;
end;$$;
revoke all on function public.klin_task_draft_v3(uuid,uuid,text,integer),public.klin_personal_draft_v3(uuid,uuid,jsonb),public.klin_task_approve_time_v3(uuid,uuid,bigint,uuid,integer),public.klin_task_apply_time_v3(uuid,uuid,uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function public.klin_task_draft_v3(uuid,uuid,text,integer),public.klin_personal_draft_v3(uuid,uuid,jsonb),public.klin_task_approve_time_v3(uuid,uuid,bigint,uuid,integer),public.klin_task_apply_time_v3(uuid,uuid,uuid,bigint) to service_role;
create function public.klin_task_list_v3(p_owner uuid) returns setof public.klin_task_controls_v3
language plpgsql security invoker set search_path='' as $$
begin
 update public.klin_task_controls_v3 set state='expired',revision=revision+1 where owner_id=p_owner and state in ('running','paused') and deadline<=clock_timestamp();
 return query select * from public.klin_task_controls_v3 where owner_id=p_owner order by created_at desc limit 50;
end;$$;
revoke all on function public.klin_task_list_v3(uuid) from public,anon,authenticated,service_role;
grant execute on function public.klin_task_list_v3(uuid) to service_role;
commit;
