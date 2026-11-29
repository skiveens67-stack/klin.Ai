create table public.klin_api_keys(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 name text not null check(char_length(name) between 1 and 60),
 key_hash text not null unique check(key_hash ~ '^[a-f0-9]{64}$'),
 prefix text not null,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '90 days'),
 revoked_at timestamptz,
 last_used_at timestamptz
);
create index klin_api_keys_owner on public.klin_api_keys(user_id);
create table public.klin_api_requests(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 key_id uuid not null references public.klin_api_keys(id) on delete cascade,
 state text not null default 'reserved' check(state in ('reserved','settled','refunded')),
 created_at timestamptz not null default now()
);
create index klin_api_requests_rate on public.klin_api_requests(user_id,created_at);
alter table public.klin_api_keys enable row level security;
alter table public.klin_api_requests enable row level security;
revoke all on public.klin_api_keys,public.klin_api_requests from public,anon,authenticated;
grant select,insert,update on public.klin_api_keys,public.klin_api_requests to service_role;
create function public.klin_create_api_key(p_user uuid,p_name text,p_hash text,p_prefix text) returns uuid language plpgsql security invoker set search_path=public as $$
declare new_id uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,193));
 if (select count(*) from public.klin_api_keys where user_id=p_user and revoked_at is null and expires_at>now())>=5 then raise exception 'Key limit reached'; end if;
 if (select count(*) from public.klin_api_keys where user_id=p_user and created_at>now()-interval '1 day')>=10 then raise exception 'Daily key creation limit reached'; end if;
 insert into public.klin_api_keys(user_id,name,key_hash,prefix) values(p_user,p_name,p_hash,p_prefix) returning id into new_id;
 return new_id;
end;$$;
create function public.klin_reserve_api_request(p_hash text,p_id uuid) returns uuid language plpgsql security invoker set search_path=public as $$
declare owner_id uuid; api_key_id uuid; credit bigint; debit bigint;
begin
 select user_id,id into owner_id,api_key_id from public.klin_api_keys where key_hash=p_hash and revoked_at is null and expires_at>now();
 if not found then raise exception 'Invalid API key'; end if;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text,193));
 -- Recheck after acquiring the lock. Keep revocation and request authorization serialized.
 perform 1 from public.klin_api_keys where id=api_key_id and revoked_at is null and expires_at>now() for update;
 if not found then raise exception 'Invalid API key'; end if;
 if (select count(*) from public.klin_api_requests where user_id=owner_id and created_at>now()-interval '1 minute')>=5 or
    (select count(*) from public.klin_api_requests where user_id=owner_id and created_at>now()-interval '1 day')>=100 then raise exception 'Rate limit reached'; end if;
 if (select count(*) from public.klin_api_requests where user_id=owner_id and state='reserved' and created_at>now()-interval '2 minutes')>=2 then raise exception 'Rate limit reached'; end if;
 insert into public.klin_chat_credit_accounts(user_id) values(owner_id) on conflict do nothing;
 select tenths into credit from public.klin_chat_credit_accounts where user_id=owner_id for update;
 debit:=greatest(0,(7-credit+9)/10);
 if debit>0 then perform public.post_wallet_transaction(owner_id,-debit,'spend','api:'||p_id::text,'API chat credit allocation',null,jsonb_build_object('api_request_id',p_id)); end if;
 update public.klin_chat_credit_accounts set tenths=credit+debit*10-7 where user_id=owner_id;
 insert into public.klin_api_requests(id,user_id,key_id) values(p_id,owner_id,api_key_id);
 update public.klin_api_keys set last_used_at=now() where id=api_key_id;
 return owner_id;
end;$$;
create function public.klin_finish_api_request(p_user uuid,p_id uuid,p_success boolean) returns void language plpgsql security invoker set search_path=public as $$
begin
 perform 1 from public.klin_chat_credit_accounts where user_id=p_user for update;
 update public.klin_api_requests set state=case when p_success then 'settled' else 'refunded' end where user_id=p_user and id=p_id and state='reserved';
 if found and not p_success then update public.klin_chat_credit_accounts set tenths=tenths+7 where user_id=p_user; end if;
end;$$;
revoke all on function public.klin_create_api_key(uuid,text,text,text),public.klin_reserve_api_request(text,uuid),public.klin_finish_api_request(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.klin_create_api_key(uuid,text,text,text),public.klin_reserve_api_request(text,uuid),public.klin_finish_api_request(uuid,uuid,boolean) to service_role;
