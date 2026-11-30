-- Whole-Gem wallet remains compatible; prepaid fractional change is restricted to chat.
create table public.klin_chat_credit_accounts(user_id uuid primary key references auth.users(id) on delete cascade, tenths bigint not null default 0 check(tenths>=0));
create table public.klin_chat_charges(id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade, conversation_id uuid not null, state text not null default 'reserved' check(state in ('reserved','settled','refunded')), created_at timestamptz not null default now());
alter table public.klin_chat_credit_accounts enable row level security;
alter table public.klin_chat_charges enable row level security;
revoke all on public.klin_chat_credit_accounts,public.klin_chat_charges from public,anon,authenticated;
grant all on public.klin_chat_credit_accounts,public.klin_chat_charges to service_role;
create function public.klin_charge_chat_message(p_user uuid,p_conversation uuid,p_id uuid,p_content text,p_metadata jsonb) returns public.messages language plpgsql set search_path=public as $$
declare credit bigint; debit bigint; m public.messages;
begin
 if not exists(select 1 from public.conversations where id=p_conversation and user_id=p_user and assistant_key='klinie') then raise exception 'Conversation unavailable'; end if;
 insert into public.klin_chat_credit_accounts(user_id) values(p_user) on conflict do nothing;
 select tenths into credit from public.klin_chat_credit_accounts where user_id=p_user for update;
 if exists(select 1 from public.klin_chat_charges where id=p_id) then raise exception 'Duplicate message request'; end if;
 debit:=greatest(0,(7-credit+9)/10);
 if debit>0 then perform public.post_wallet_transaction(p_user,-debit,'spend','chat:'||p_id::text,'Chat credit allocation',null,jsonb_build_object('chat_message_id',p_id)); end if;
 update public.klin_chat_credit_accounts set tenths=credit+debit*10-7 where user_id=p_user;
 insert into public.klin_chat_charges(id,user_id,conversation_id) values(p_id,p_user,p_conversation);
 insert into public.messages(id,conversation_id,user_id,role,content,status,metadata) values(p_id,p_conversation,p_user,'user',p_content,'complete',coalesce(p_metadata,'{}'::jsonb)) returning * into m;
 return m;
end;$$;
create function public.klin_finish_chat_charge(p_user uuid,p_id uuid,p_success boolean) returns void language plpgsql set search_path=public as $$
begin
 perform 1 from public.klin_chat_credit_accounts where user_id=p_user for update;
 update public.klin_chat_charges set state=case when p_success then 'settled' else 'refunded' end where id=p_id and user_id=p_user and state='reserved';
 if found and not p_success then update public.klin_chat_credit_accounts set tenths=tenths+7 where user_id=p_user; end if;
end;$$;
revoke all on function public.klin_charge_chat_message(uuid,uuid,uuid,text,jsonb),public.klin_finish_chat_charge(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.klin_charge_chat_message(uuid,uuid,uuid,text,jsonb),public.klin_finish_chat_charge(uuid,uuid,boolean) to service_role;
