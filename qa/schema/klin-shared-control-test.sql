-- Assumes disposable fixture users from phase integration tests.
do $$begin
 if has_table_privilege('authenticated','public.klin_task_controls_v3','UPDATE') or has_function_privilege('anon','public.klin_task_start_v3(uuid,uuid,bigint)','EXECUTE') or has_table_privilege('anon','public.klin_personal_drafts_v3','SELECT') then raise exception 'Unsafe grants';end if;
end;$$;
set role service_role;
do $$declare owner uuid:='00000000-0000-4000-8000-000000000001'; other uuid:='00000000-0000-4000-8000-000000000002'; task uuid:='40000000-0000-4000-8000-000000000001';begin
 insert into public.klin_task_controls_v3(id,owner_id,description,duration_seconds) values(task,owner,'Fixture',60);
 if public.klin_task_start_v3(other,task,1) then raise exception 'Cross owner start';end if;
 if not public.klin_task_start_v3(owner,task,1) then raise exception 'Start failed';end if;
 if public.klin_task_start_v3(owner,task,1) then raise exception 'Duplicate start';end if;
 if not public.klin_task_control_v3(owner,task,2,'pause') then raise exception 'Pause failed';end if;
 if public.klin_task_checkpoint_v3(owner,task,2,repeat('a',64),false) then raise exception 'Stale commit';end if;
 if not public.klin_task_control_v3(owner,task,3,'resume') then raise exception 'Resume failed';end if;
 if not public.klin_task_checkpoint_v3(owner,task,4,repeat('b',64),false) then raise exception 'Checkpoint failed';end if;
 update public.klin_task_controls_v3 set started_at=clock_timestamp()-interval '120 seconds',deadline=clock_timestamp()-interval '60 seconds' where id=task;
 if public.klin_task_checkpoint_v3(owner,task,5,repeat('c',64),true) then raise exception 'Late commit';end if;
 if not exists(select 1 from public.klin_task_controls_v3 where id=task and state='expired' and checkpoint_hash=repeat('b',64)) then raise exception 'Expiry lost checkpoint';end if;
end;$$;
reset role;
select 'Shared control plane fixture passed' as result;
