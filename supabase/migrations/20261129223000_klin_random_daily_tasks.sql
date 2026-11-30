create table public.klin_random_quests(
 user_id uuid not null references auth.users(id) on delete cascade,
 quest_day date not null,
 slot integer not null check(slot between 1 and 15),
 category text not null check(category in ('math','logic','words','coding','security','activity')),
 prompt text not null,
 choices jsonb,
 correct_answer text,
 activity text,
 target integer not null default 1,
 reward integer not null default 1 check(reward between 1 and 3),
 completed_at timestamptz,
 claimed_at timestamptz,
 attempts integer not null default 0,
 last_attempt_at timestamptz,
 primary key(user_id,quest_day,slot)
);
alter table public.klin_random_quests enable row level security;
revoke all on public.klin_random_quests from public,anon,authenticated;
grant select,insert,update on public.klin_random_quests to service_role;
create function public.klin_prepare_quests(p_user uuid) returns void language plpgsql security invoker set search_path=public as $$
declare d date:=(now() at time zone 'UTC')::date; i integer:=0; k integer; a integer; b integer; q text; ans text; cat text; opts jsonb; act text; goal integer; award integer;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,291));
 if exists(select 1 from public.klin_random_quests where user_id=p_user and quest_day=d) then return; end if;
 -- Randomly select distinct templates; persist the exact set so refreshes cannot reroll.
 for k in select n from generate_series(1,24) n order by random() limit 15 loop
  i:=i+1;a:=2+floor(random()*18)::integer;b:=2+floor(random()*10)::integer;
  q:=null;ans:=null;cat:='math';opts:=null;act:=null;goal:=1;award:=1;
  case k
   when 1 then q:=format('Calculate %s + %s.',a,b);ans:=(a+b)::text;
   when 2 then q:=format('Calculate %s × %s.',a,b);ans:=(a*b)::text;
   when 3 then q:=format('Calculate %s − %s.',a+b,b);ans:=a::text;
   when 4 then q:=format('Calculate %s ÷ %s.',a*b,b);ans:=a::text;
   when 5 then q:=format('What is twice %s?',a);ans:=(2*a)::text;
   when 6 then cat:='logic';q:=format('Complete the sequence: %s, %s, %s, ?',a,a+b,a+2*b);ans:=(a+3*b)::text;
   when 7 then cat:='logic';q:=format('You have %s boxes with %s items each. How many items total?',a,b);ans:=(a*b)::text;
   when 8 then cat:='logic';q:=format('Which number is larger: %s or %s?',a,a+b);ans:=(a+b)::text;opts:=jsonb_build_array(a::text,(a+b)::text);
   when 9 then cat:='words';q:='Which word is a synonym for quick?';ans:='fast';opts:='["fast","slow","heavy","quiet"]'::jsonb;
   when 10 then cat:='words';q:='Which word means the opposite of empty?';ans:='full';opts:='["open","full","small","cold"]'::jsonb;
   when 11 then cat:='words';q:='How many letters are in the word planet?';ans:='6';
   when 12 then cat:='words';q:='Which is spelled correctly?';ans:='website';opts:='["websiet","website","websit","webcite"]'::jsonb;
   when 13 then cat:='coding';q:='Which language describes the structure of a web page?';ans:='html';opts:='["HTML","CSS","SQL","PNG"]'::jsonb;
   when 14 then cat:='coding';q:='Which tool is primarily used to track code revisions?';ans:='git';opts:='["Git","JPEG","MP3","HDMI"]'::jsonb;
   when 15 then cat:='coding';q:='What is the result of 3 * 4 in JavaScript?';ans:='12';
   when 16 then cat:='security';q:='Where should a private API key be stored?';ans:='server secret';opts:='["Public webpage","Server secret","Public repository","Profile bio"]'::jsonb;
   when 17 then cat:='security';q:='What should you do before sending an AI-drafted email?';ans:='review recipient and text';opts:='["Review recipient and text","Share your password","Disable security"]'::jsonb;
   when 18 then cat:='security';q:='Which connection encrypts ordinary web traffic?';ans:='https';opts:='["HTTPS","HTTP","Plain text"]'::jsonb;
   when 19 then cat:='logic';q:=format('A minute has 60 seconds. How many seconds are in %s minutes?',b);ans:=(60*b)::text;
   when 20 then cat:='math';q:=format('What is 10%% of %s?',a*10);ans:=a::text;
   when 21 then cat:='activity';q:='Complete one answered chat today.';act:='chat';goal:=1;award:=2;
   when 22 then cat:='activity';q:='Complete three answered chats today.';act:='chat';goal:=3;award:=3;
   when 23 then cat:='activity';q:='Upload one supported file to your private Klin library today.';act:='file';goal:=1;award:=2;
   when 24 then cat:='activity';q:='Create a new conversation today.';act:='conversation';goal:=1;award:=1;
  end case;
  if opts is not null then select jsonb_agg(value order by random()) into opts from jsonb_array_elements(opts); end if;
  insert into public.klin_random_quests(user_id,quest_day,slot,category,prompt,choices,correct_answer,activity,target,reward) values(p_user,d,i,cat,q,opts,ans,act,goal,award);
 end loop;
end;$$;
create function public.klin_refresh_quests(p_user uuid) returns jsonb language plpgsql security invoker set search_path=public as $$
declare d date:=(now() at time zone 'UTC')::date; start_at timestamptz:=d::timestamp at time zone 'UTC'; stop_at timestamptz:=(d+1)::timestamp at time zone 'UTC'; chats integer; files integer; conv integer; result jsonb;
begin
 perform public.klin_prepare_quests(p_user);
 select count(*) into chats from public.klin_chat_charges where user_id=p_user and state='settled' and created_at>=start_at and created_at<stop_at;
 select count(*) into files from public.klin_chat_files where user_id=p_user and status='ready' and created_at>=start_at and created_at<stop_at;
 select count(*) into conv from public.conversations where user_id=p_user and created_at>=start_at and created_at<stop_at;
 update public.klin_random_quests set completed_at=now() where user_id=p_user and quest_day=d and completed_at is null and activity is not null and (case activity when 'chat' then chats when 'file' then files when 'conversation' then conv else 0 end)>=target;
 select coalesce(jsonb_agg(jsonb_build_object('id',slot,'category',category,'prompt',prompt,'choices',choices,'reward',reward,'completed',completed_at is not null,'claimed',claimed_at is not null,'attempts',attempts,'progress',case when activity is null then case when completed_at is null then 0 else 1 end else least(target,case activity when 'chat' then chats when 'file' then files when 'conversation' then conv else 0 end) end,'target',target,'activity',activity) order by slot),'[]'::jsonb) into result from public.klin_random_quests where user_id=p_user and quest_day=d;
 return jsonb_build_object('day',d,'quests',result);
end;$$;
create function public.klin_complete_quest(p_user uuid,p_slot integer,p_answer text) returns text language plpgsql security invoker set search_path=public as $$
declare d date:=(now() at time zone 'UTC')::date; q public.klin_random_quests;
begin
 perform public.klin_prepare_quests(p_user);
 select * into q from public.klin_random_quests where user_id=p_user and quest_day=d and slot=p_slot for update;
 if not found then return 'invalid'; end if;
 if q.completed_at is not null then return 'complete'; end if;
 if q.activity is not null then perform public.klin_refresh_quests(p_user);if exists(select 1 from public.klin_random_quests where user_id=p_user and quest_day=d and slot=p_slot and completed_at is not null) then return 'complete';end if;return 'incomplete';end if;
 if q.attempts>=5 then return 'attempt_limit';end if;
 if q.last_attempt_at>now()-interval '3 seconds' then return 'slow_down';end if;
 if lower(trim(coalesce(p_answer,'')))=q.correct_answer then update public.klin_random_quests set completed_at=now(),attempts=attempts+1,last_attempt_at=now() where user_id=p_user and quest_day=d and slot=p_slot;return 'complete';end if;
 update public.klin_random_quests set attempts=attempts+1,last_attempt_at=now() where user_id=p_user and quest_day=d and slot=p_slot;
 return 'incorrect';
end;$$;
create function public.klin_claim_random_quest(p_user uuid,p_slot integer) returns integer language plpgsql security invoker set search_path=public as $$
declare d date:=(now() at time zone 'UTC')::date; q public.klin_random_quests;
begin
 perform public.klin_refresh_quests(p_user);
 select * into q from public.klin_random_quests where user_id=p_user and quest_day=d and slot=p_slot for update;
 if not found or q.completed_at is null then return -1; end if;
 if q.claimed_at is not null then return 0;end if;
 perform public.post_wallet_transaction(p_user,q.reward,'promotion','klin:quest:v2:'||d::text||':'||p_slot,'Completed daily task',null,jsonb_build_object('wallet_bucket','subscription','slot',p_slot,'day',d));
 update public.klin_random_quests set claimed_at=now() where user_id=p_user and quest_day=d and slot=p_slot;
 return q.reward;
end;$$;
revoke all on function public.klin_prepare_quests(uuid),public.klin_refresh_quests(uuid),public.klin_complete_quest(uuid,integer,text),public.klin_claim_random_quest(uuid,integer),public.klin_claim_daily_quest(uuid,text) from public,anon,authenticated;
grant execute on function public.klin_prepare_quests(uuid),public.klin_refresh_quests(uuid),public.klin_complete_quest(uuid,integer,text),public.klin_claim_random_quest(uuid,integer) to service_role;
revoke execute on function public.klin_claim_daily_quest(uuid,text) from service_role;
