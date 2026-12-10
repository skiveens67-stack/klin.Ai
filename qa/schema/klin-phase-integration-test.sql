\set ON_ERROR_STOP on
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
do $$begin
 if has_table_privilege('anon','public.klin_creator_groups_v2','SELECT') or has_table_privilege('authenticated','public.klin_identity_attestations_v2','SELECT') or has_function_privilege('authenticated','public.klin_cast_charity_vote_v2(uuid,text)','EXECUTE') then raise exception 'Unsafe grants';end if;
end;$$;
set role service_role;
select public.klin_create_group_v2(repeat('a',32),'00000000-0000-4000-8000-000000000001','Fixture game','game',repeat('b',32),repeat('c',64));
do $$declare i integer;begin
 if not exists(select 1 from public.klin_creator_members_v2 where group_id=repeat('a',32) and role='owner' and status='active') then raise exception 'Owner missing';end if;
 for i in 1..10 loop if not public.klin_group_join_limit_v2('00000000-0000-4000-8000-000000000002') then raise exception 'Premature limit';end if;end loop;
 if public.klin_group_join_limit_v2('00000000-0000-4000-8000-000000000002') then raise exception 'Rate limit failed';end if;
end;$$;
reset role;
insert into public.klin_charity_slate_v2(election_year,charity_id,name,category,draw_order,verified)
select 2027,'c'||i,'Fixture charity '||i,case when i<10 then 'homeless' when i<20 then 'animal' else 'children' end,i,true from generate_series(0,29) i;
insert into public.klin_identity_attestations_v2(user_id,provider_session_id,person_key,status,verified_at,expires_at)
values('00000000-0000-4000-8000-000000000001','session1','same-person','verified',now()-interval '1 day',now()+interval '1 day'),('00000000-0000-4000-8000-000000000002','session2','same-person','verified',now()-interval '1 day',now()+interval '1 day');
set role service_role;
insert into public.klin_charity_ballots_v2(election_year,person_key,vote_day,charity_id) values(2027,'same-person','2027-12-22','c11');
do $$begin
 begin insert into public.klin_charity_ballots_v2(election_year,person_key,vote_day,charity_id) values(2027,'same-person','2027-12-22','c12');raise exception 'Duplicate vote accepted';exception when unique_violation then null;end;
 if (select votes from public.klin_charity_rankings_v2(2027,'2027-12-22') where charity_id='c11')<>1 then raise exception 'Wrong ranking';end if;
 if (select votes from public.klin_charity_rankings_v2(2027,'2027-12-21') where charity_id='c11')<>0 then raise exception 'Cutoff failed';end if;
 -- Without a verified person and complete current slate the callable route must fail closed.
 if public.klin_cast_charity_vote_v2('00000000-0000-4000-8000-000000000099','c11') then raise exception 'Unverified voter accepted';end if;
end;$$;
reset role;
select 'Phase integration SQL checks passed' as result;

-- Isolated encrypted envelope storage, uniqueness, revocation and deletion cascade.
insert into public.conversations(id) values('10000000-0000-4000-8000-000000000001');
do $$begin
 if has_table_privilege('anon','public.klin_chat_plugin_v2','SELECT') or has_table_privilege('authenticated','public.klin_chat_plugin_v2','UPDATE') then raise exception 'Unsafe plugin grants';end if;
end;$$;
set role service_role;
insert into public.klin_chat_plugin_v2(id,owner_id,conversation_id,provider,envelope) values('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','github','{"fixture":"encrypted envelope placeholder"}');
do $$begin
 begin insert into public.klin_chat_plugin_v2(id,owner_id,conversation_id,provider,envelope) values('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','github','{}');raise exception 'Duplicate connection accepted';exception when unique_violation then null;end;
end;$$;
update public.klin_chat_plugin_v2 set revoked_at=now(),envelope=null where id='20000000-0000-4000-8000-000000000001';
reset role;
delete from public.conversations where id='10000000-0000-4000-8000-000000000001';
do $$begin if exists(select 1 from public.klin_chat_plugin_v2) then raise exception 'Credential not cascaded';end if;end;$$;
select 'Plugin storage checks passed' as result;

-- Shared draft permissions: owner links, pending users cannot read, editors can edit, viewers cannot edit.
insert into public.creator_projects(id,owner_user_id,project_type,title,description,status) values('30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','game','Original','Original brief','draft');
set role service_role;
do $$declare stamp timestamptz;begin
 if public.klin_group_link_project_v2('00000000-0000-4000-8000-000000000002',repeat('a',32),'30000000-0000-4000-8000-000000000001') then raise exception 'Nonowner linked';end if;
 if not public.klin_group_link_project_v2('00000000-0000-4000-8000-000000000001',repeat('a',32),'30000000-0000-4000-8000-000000000001') then raise exception 'Owner linking failed';end if;
 insert into public.klin_creator_members_v2(group_id,user_id,role,status) values(repeat('a',32),'00000000-0000-4000-8000-000000000002','viewer','pending');
 if exists(select 1 from public.klin_group_list_projects_v2('00000000-0000-4000-8000-000000000002',repeat('a',32))) then raise exception 'Pending member read';end if;
 update public.klin_creator_members_v2 set status='active' where user_id='00000000-0000-4000-8000-000000000002';
 select updated_at into stamp from public.klin_group_list_projects_v2('00000000-0000-4000-8000-000000000002',repeat('a',32));
 if stamp is null then raise exception 'Viewer cannot read';end if;
 if public.klin_group_edit_project_v2('00000000-0000-4000-8000-000000000002',repeat('a',32),'30000000-0000-4000-8000-000000000001','Bad',null,stamp) then raise exception 'Viewer edit';end if;
 update public.klin_creator_members_v2 set role='editor' where user_id='00000000-0000-4000-8000-000000000002';
 if not public.klin_group_edit_project_v2('00000000-0000-4000-8000-000000000002',repeat('a',32),'30000000-0000-4000-8000-000000000001','Updated',null,stamp) then raise exception 'Editor denied';end if;
 if public.klin_group_edit_project_v2('00000000-0000-4000-8000-000000000002',repeat('a',32),'30000000-0000-4000-8000-000000000001','Stale',null,stamp) then raise exception 'Stale edit';end if;
 update public.klin_creator_members_v2 set role='viewer',status='denied' where user_id='00000000-0000-4000-8000-000000000002';
 if exists(select 1 from public.klin_group_list_projects_v2('00000000-0000-4000-8000-000000000002',repeat('a',32))) then raise exception 'Removed member read';end if;
 if public.klin_group_edit_project_v2('00000000-0000-4000-8000-000000000002',repeat('a',32),'30000000-0000-4000-8000-000000000001','Revoked edit',null,stamp) then raise exception 'Removed member edit';end if;
 if not public.klin_group_unlink_project_v2('00000000-0000-4000-8000-000000000001',repeat('a',32),'30000000-0000-4000-8000-000000000001') then raise exception 'Unlink failed';end if;
 if exists(select 1 from public.klin_group_list_projects_v2('00000000-0000-4000-8000-000000000002',repeat('a',32))) then raise exception 'Unlinked read';end if;
end;$$;
reset role;
select 'Group collaboration checks passed' as result;
