create table public.klin_media_generations(id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,kind text not null check(kind in ('image','video')),own_key boolean not null,cost integer not null check(cost>0),purchased_debit bigint not null,subscription_debit bigint not null,state text not null default 'reserved' check(state in ('reserved','ready','refunded')),mime text,size_bytes bigint,created_at timestamptz not null default now());
create index klin_media_user_day on public.klin_media_generations(user_id,created_at);
alter table public.klin_media_generations enable row level security;
revoke all on public.klin_media_generations from public,anon,authenticated;
grant select,insert,update on public.klin_media_generations to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('klin-generated-media','klin-generated-media',false,25000000,array['image/png','image/jpeg','video/mp4']) on conflict(id) do nothing;
create function public.klin_reserve_media(p_user uuid,p_id uuid,p_kind text,p_own boolean) returns integer language plpgsql security invoker set search_path=public as $$
declare paid boolean; amount integer; cap integer; global_cap integer; tx public.wallet_transactions;
begin
 if p_kind not in ('image','video') or p_own is null then raise exception 'Invalid media kind';end if;
 perform pg_advisory_xact_lock(hashtextextended('klin-media-global',808));
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,809));
 select exists(select 1 from public.subscriptions where user_id=p_user and plan_code<>'free' and status in ('active','trialing') and (current_period_end is null or current_period_end>now())) into paid;
 cap:=case when p_kind='image' then case when paid then 20 else 5 end else case when paid then 3 else 1 end end;
 global_cap:=case when p_kind='image' then 20 else 5 end;
 amount:=case when p_kind='image' then case when p_own then 3 when paid then 8 else 10 end else case when p_own then 5 when paid then 25 else 30 end end;
 if exists(select 1 from public.klin_media_generations where id=p_id) then raise exception 'Duplicate request';end if;
 if (select count(*) from public.klin_media_generations where user_id=p_user and kind=p_kind and created_at>now()-interval '24 hours')>=cap then raise exception 'Daily generation limit reached';end if;
 if exists(select 1 from public.klin_media_generations where user_id=p_user and state='reserved' and created_at>now()-interval '10 minutes') then raise exception 'Another generation is pending';end if;
 if not p_own and (select count(*) from public.klin_media_generations where not own_key and kind=p_kind and created_at>now()-interval '24 hours')>=global_cap then raise exception 'Klin shared daily generation limit reached';end if;
 tx:=public.post_wallet_transaction(p_user,-amount,'spend','media:'||p_id::text,'AI media generation',null,jsonb_build_object('kind',p_kind));
 insert into public.klin_media_generations(id,user_id,kind,own_key,cost,purchased_debit,subscription_debit) values(p_id,p_user,p_kind,p_own,amount,-(tx.metadata->>'purchased_delta_gems')::bigint,-(tx.metadata->>'subscription_delta_gems')::bigint);
 return amount;
end;$$;
create function public.klin_finish_media(p_user uuid,p_id uuid,p_success boolean,p_mime text,p_size bigint) returns void language plpgsql security invoker set search_path=public as $$
declare r public.klin_media_generations;
begin
 select * into r from public.klin_media_generations where id=p_id and user_id=p_user for update;
 if not found or r.state<>'reserved' then return;end if;
 if p_success then
 if p_mime not in ('image/jpeg','image/png','video/mp4') or p_size is null or p_size<1 or p_size>25000000 then raise exception 'Invalid result';end if;
 update public.klin_media_generations set state='ready',mime=p_mime,size_bytes=p_size where id=p_id;
 else
 if r.purchased_debit>0 then perform public.post_wallet_transaction(p_user,r.purchased_debit,'refund','media:refund:p:'||p_id::text,'Failed generation refund',null,jsonb_build_object('wallet_bucket','purchased'));end if;
 if r.subscription_debit>0 then perform public.post_wallet_transaction(p_user,r.subscription_debit,'refund','media:refund:s:'||p_id::text,'Failed generation refund',null,jsonb_build_object('wallet_bucket','subscription'));end if;
 update public.klin_media_generations set state='refunded' where id=p_id;
 end if;
end;$$;
revoke all on function public.klin_reserve_media(uuid,uuid,text,boolean),public.klin_finish_media(uuid,uuid,boolean,text,bigint) from public,anon,authenticated;
grant execute on function public.klin_reserve_media(uuid,uuid,text,boolean),public.klin_finish_media(uuid,uuid,boolean,text,bigint) to service_role;