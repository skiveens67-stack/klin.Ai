-- REVIEW DRAFT: apply only after isolated tests and approval. Not an automatic migration.
-- Preserve current media quantities, shared platform caps, wallet debits, preview restrictions,
-- and retry safeguards. Free gets rolling seven-day allowance; active paid gets rolling 24h.
begin;
create or replace function public.klin_media_user_allowance(p_user uuid)
returns jsonb
language sql stable set search_path to 'public'
as $function$
 select jsonb_build_object(
 'images',greatest(5,coalesce(max((a.limits->>'images')::integer),5)),
 'videos',greatest(3,coalesce(max((a.limits->>'videos')::integer),3)),
 'period_hours',case when coalesce(bool_or(s.plan_code<>'free'),false) then 24 else 168 end
 )
 from public.subscriptions s
 cross join lateral (select public.klin_media_plan_allowance(s.plan_code) as limits) a
 where s.user_id=p_user and s.status in ('active','trialing') and (s.current_period_end is null or s.current_period_end>now());
$function$;
-- Preserve existing function security, wallet logic and owner guard. Fail closed on source drift.
do $patch$
declare fn text; definition text; old_window text; new_window text; hits integer;
begin
 old_window:='where user_id=p_user and kind=p_kind and state in (''ready'',''reserved'') and created_at>now()-interval ''24 hours''';
 new_window:='where user_id=p_user and kind=p_kind and state in (''ready'',''reserved'') and created_at>now()-make_interval(hours => (limits->>''period_hours'')::integer)';
 foreach fn in array array['klin_reserve_media','klin_reserve_preview_image'] loop
  select pg_get_functiondef(to_regprocedure('public.'||fn||'(uuid,uuid,text,boolean)')) into definition;
  if definition is null then raise exception 'Missing expected function %',fn; end if;
  hits:=(length(definition)-length(replace(definition,old_window,'')))/length(old_window);
  if hits<>1 then raise exception 'Allowance window changed in %, inspect before applying',fn; end if;
  definition:=replace(definition,old_window,new_window);
  old_window:='where user_id=p_user and kind=p_kind and created_at>now()-interval ''24 hours''';
  new_window:='where user_id=p_user and kind=p_kind and created_at>now()-make_interval(hours => (limits->>''period_hours'')::integer)';
  hits:=(length(definition)-length(replace(definition,old_window,'')))/length(old_window);
  if hits<>1 then raise exception 'Retry window changed in %, inspect before applying',fn; end if;
  definition:=replace(definition,old_window,new_window);
  definition:=replace(definition,'Daily generation limit reached','Account generation limit reached');
  definition:=replace(definition,'Daily retry limit reached','Account retry limit reached');
  execute definition;
  old_window:='where user_id=p_user and kind=p_kind and state in (''ready'',''reserved'') and created_at>now()-interval ''24 hours''';
  new_window:='where user_id=p_user and kind=p_kind and state in (''ready'',''reserved'') and created_at>now()-make_interval(hours => (limits->>''period_hours'')::integer)';
 end loop;
end;
$patch$;
-- Deliberately roll back this review draft; a reviewed migration must replace this after testing.
rollback;
