-- The caller verifies auth with the server; foreign keys enforce valid user IDs.
-- Do not grant service_role access to auth.users.
do $$
declare def text;
begin
 select pg_get_functiondef('public.klin_claim_free_gems(uuid)'::regprocedure) into def;
 if position('if not exists(select 1 from auth.users where id=p_user) then return 0; end if;' in def)=0 then raise exception 'Expected function guard not found'; end if;
 execute replace(def,'if not exists(select 1 from auth.users where id=p_user) then return 0; end if;','if p_user is null then return 0; end if;');
end $$;
revoke all on function public.klin_claim_free_gems(uuid) from public,anon,authenticated;
grant execute on function public.klin_claim_free_gems(uuid) to service_role;
