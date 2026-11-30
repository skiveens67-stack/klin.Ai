do $$ declare def text; begin
 select pg_get_functiondef('public.klin_reserve_media(uuid,uuid,text,boolean)'::regprocedure) into def;
 if position('else case when paid then 3 else 1 end end;' in def)=0 then raise exception 'Expected video limit not found'; end if;
 execute replace(def,'else case when paid then 3 else 1 end end;','else 3 end;');
end $$;
revoke all on function public.klin_reserve_media(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.klin_reserve_media(uuid,uuid,text,boolean) to service_role;