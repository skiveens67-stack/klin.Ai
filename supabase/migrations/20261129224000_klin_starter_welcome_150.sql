do $$ declare def text; begin
 select pg_get_functiondef('public.klin_claim_free_gems(uuid)'::regprocedure) into def;
 if position('p_user,500,' in def)=0 or position('return 500;' in def)=0 then raise exception 'Expected welcome grant not found'; end if;
 execute replace(replace(def,'p_user,500,','p_user,150,'),'return 500;','return 150;');
end $$;
revoke all on function public.klin_claim_free_gems(uuid) from public,anon,authenticated;
grant execute on function public.klin_claim_free_gems(uuid) to service_role;