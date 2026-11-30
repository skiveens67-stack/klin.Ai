create table public.klin_daily_quest_claims(user_id uuid not null references auth.users(id) on delete cascade,quest_day date not null,quest text not null check(quest in ('checkin','three_answers')),created_at timestamptz not null default now(),primary key(user_id,quest_day,quest));
alter table public.klin_daily_quest_claims enable row level security;
revoke all on public.klin_daily_quest_claims from public,anon,authenticated;
grant all on public.klin_daily_quest_claims to service_role;
create function public.klin_claim_daily_quest(p_user uuid,p_quest text) returns integer language plpgsql security invoker set search_path=public as $$
declare d date:=(now() at time zone 'UTC')::date; amount integer; inserted integer;
begin
 if p_quest='checkin' then amount:=5;
 elsif p_quest='three_answers' then
   amount:=2;
   if (select count(*) from public.klin_chat_charges where user_id=p_user and state='settled' and created_at>=(d::timestamp at time zone 'UTC') and created_at<((d+1)::timestamp at time zone 'UTC'))<3 then return -1; end if;
 else return -1; end if;
 insert into public.klin_daily_quest_claims(user_id,quest_day,quest) values(p_user,d,p_quest) on conflict do nothing;
 get diagnostics inserted=row_count;
 if inserted=0 then return 0; end if;
 perform public.post_wallet_transaction(p_user,amount,'promotion','klin:quest:'||d::text||':'||p_quest,'Daily quest Gems',null,jsonb_build_object('wallet_bucket','subscription','quest',p_quest));
 return amount;
end;$$;
revoke all on function public.klin_claim_daily_quest(uuid,text) from public,anon,authenticated;
grant execute on function public.klin_claim_daily_quest(uuid,text) to service_role;
