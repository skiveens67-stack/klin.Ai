CREATE OR REPLACE FUNCTION public.klin_media_plan_allowance(p_plan text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
 select coalesce((select jsonb_build_object('images',v.images,'videos',v.videos) from (values
 ('free',5,3),
 ('plus',20,4),
 ('creator',25,5),
 ('pro',30,6),
 ('galaxy',35,7),
 ('family_fortress',40,8),
 ('studio_pro',45,9),
 ('developer',50,10),
 ('merchant_enterprise',55,11),
 ('ultimate',60,12),
 ('business',80,16),
 ('enterprise',100,20)
 ) as v(plan,images,videos) where v.plan=p_plan),jsonb_build_object('images',20,'videos',3));
$function$;

CREATE OR REPLACE FUNCTION public.klin_media_user_allowance(p_user uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
 select jsonb_build_object('images',greatest(5,coalesce(max((a.limits->>'images')::integer),5)), 'videos',greatest(3,coalesce(max((a.limits->>'videos')::integer),3)))
 from public.subscriptions s
 cross join lateral (select public.klin_media_plan_allowance(s.plan_code) as limits) a
 where s.user_id=p_user and s.status in ('active','trialing') and (s.current_period_end is null or s.current_period_end>now());
$function$;

CREATE OR REPLACE FUNCTION public.klin_reserve_media(p_user uuid, p_id uuid, p_kind text, p_own boolean)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare paid boolean; limits jsonb; amount integer; cap integer; global_cap integer; tx public.wallet_transactions;
begin
 if p_kind not in ('image','video') or p_own is null then raise exception 'Invalid media kind';end if;
 perform pg_advisory_xact_lock(hashtextextended('klin-media-global',808));
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,809));
 select exists(select 1 from public.subscriptions where user_id=p_user and plan_code<>'free' and status in ('active','trialing') and (current_period_end is null or current_period_end>now())) into paid;
 limits:=public.klin_media_user_allowance(p_user); cap:=(limits->>case when p_kind='image' then 'images' else 'videos' end)::integer;
 global_cap:=case when p_kind='image' then 20 else 5 end;
 amount:=case when p_kind='image' then case when p_own then 3 when paid then 8 else 10 end else case when p_own then 5 when paid then 25 else 30 end end;
 if exists(select 1 from public.klin_media_generations where id=p_id) then raise exception 'Duplicate request';end if;
 if (select count(*) from public.klin_media_generations where user_id=p_user and kind=p_kind and created_at>now()-interval '24 hours')>=cap then raise exception 'Daily generation limit reached';end if;
 if exists(select 1 from public.klin_media_generations where user_id=p_user and state='reserved' and created_at>now()-interval '10 minutes') then raise exception 'Another generation is pending';end if;
 if not p_own and (select count(*) from public.klin_media_generations where not own_key and kind=p_kind and created_at>now()-interval '24 hours')>=global_cap then raise exception 'Klin shared daily generation limit reached';end if;
 tx:=public.post_wallet_transaction(p_user,-amount,'spend','media:'||p_id::text,'AI media generation',null,jsonb_build_object('kind',p_kind));
 insert into public.klin_media_generations(id,user_id,kind,own_key,cost,purchased_debit,subscription_debit) values(p_id,p_user,p_kind,p_own,amount,-(tx.metadata->>'purchased_delta_gems')::bigint,-(tx.metadata->>'subscription_delta_gems')::bigint);
 return amount;
end;$function$;
revoke all on function public.klin_media_plan_allowance(text) from public,anon,authenticated;
grant execute on function public.klin_media_plan_allowance(text) to service_role;
revoke all on function public.klin_media_user_allowance(uuid) from public,anon,authenticated;
grant execute on function public.klin_media_user_allowance(uuid) to service_role;
revoke all on function public.klin_reserve_media(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.klin_reserve_media(uuid,uuid,text,boolean) to service_role;