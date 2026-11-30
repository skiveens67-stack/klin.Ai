create or replace function public.reserve_klin_chat_file(p_user uuid,p_name text,p_mime text,p_size integer) returns public.klin_chat_files language plpgsql set search_path=public as $$
declare f public.klin_chat_files; new_id uuid:=gen_random_uuid();
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 if (select count(*) from public.klin_chat_files where user_id=p_user and status<>'deleted')>=10 then raise exception 'Storage quota reached'; end if;
 if (select count(*) from public.klin_chat_files where user_id=p_user and created_at>now()-interval '1 hour')>=30 then raise exception 'Upload rate limit reached'; end if;
 insert into public.klin_chat_files(id,user_id,name,mime,size_bytes,path) values(new_id,p_user,p_name,p_mime,p_size,p_user::text||'/'||new_id::text) returning * into f;
 return f;
end;$$;
revoke all on function public.reserve_klin_chat_file(uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.reserve_klin_chat_file(uuid,text,text,integer) to service_role;