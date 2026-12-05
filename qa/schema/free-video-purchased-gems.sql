begin;
-- Preserve existing media allowances, retry caps, idempotency, advisory locks and refunds.
do $migration$
declare old_sql text; new_sql text;
begin
 select pg_get_functiondef('public.klin_reserve_media(uuid,uuid,text,boolean)'::regprocedure) into old_sql;
 new_sql:=replace(old_sql,
  'jsonb_build_object(''kind'',p_kind));',
  'jsonb_build_object(''kind'',p_kind)||case when p_kind=''video'' and not p_own and not paid then jsonb_build_object(''wallet_bucket'',''purchased'') else ''{}''::jsonb end);');
 if new_sql=old_sql then raise exception 'Expected media reservation implementation not found; review schema before applying';end if;
 execute new_sql;
end;
$migration$;
revoke all on function public.klin_reserve_media(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.klin_reserve_media(uuid,uuid,text,boolean) to service_role;
commit;
