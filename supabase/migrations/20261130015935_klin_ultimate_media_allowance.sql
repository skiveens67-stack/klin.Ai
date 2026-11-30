do $migration$
declare def text;
begin
 select pg_get_functiondef('public.klin_reserve_media(uuid,uuid,text,boolean)'::regprocedure) into def;
 if position('declare paid boolean; amount integer;' in def)=0 or position('cap:=case when p_kind=''image'' then case when paid then 20 else 5 end else 3 end;' in def)=0 then raise exception 'Media quota source changed; review required'; end if;
 def:=replace(def,'declare paid boolean; amount integer;','declare paid boolean; ultimate boolean; amount integer;');
 def:=replace(def,'cap:=case when p_kind=''image'' then case when paid then 20 else 5 end else 3 end;', 'select exists(select 1 from public.subscriptions where user_id=p_user and plan_code in (''ultimate'',''business'',''enterprise'') and status in (''active'',''trialing'') and (current_period_end is null or current_period_end>now())) into ultimate; cap:=case when p_kind=''image'' then case when ultimate then 60 when paid then 20 else 5 end else case when ultimate then 10 else 3 end end;');
 execute def;
end $migration$;
revoke all on function public.klin_reserve_media(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.klin_reserve_media(uuid,uuid,text,boolean) to service_role;