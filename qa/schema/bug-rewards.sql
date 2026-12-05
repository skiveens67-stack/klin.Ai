-- Staged schema: apply in an isolated database and verify before release.
begin;
create table if not exists public.klin_bug_reports (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check (char_length(title) between 5 and 120),
 details text not null check (char_length(details) between 20 and 4000),
 area text not null check (char_length(area) between 1 and 80),
 status text not null default 'pending' check (status in ('pending','verified','duplicate','rejected')),
 severity text check (severity in ('minor','low','medium','high','critical')),
 reward_cents integer not null default 0 check (reward_cents between 0 and 15000),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 fingerprint text,
 constraint bug_verified_reward check ((status='verified' and severity is not null and reward_cents>0 and fingerprint is not null) or (status<>'verified' and reward_cents=0))
);
create unique index if not exists klin_bug_unique_verified on public.klin_bug_reports(fingerprint) where status='verified';
create index if not exists klin_bug_user_date on public.klin_bug_reports(user_id,created_at desc);
create table if not exists public.klin_bug_reward_remainders (
 user_id uuid primary key references auth.users(id) on delete cascade,
 cents integer not null default 0 check(cents between 0 and 99)
);
alter table public.klin_bug_reports enable row level security;
alter table public.klin_bug_reward_remainders enable row level security;
revoke all on public.klin_bug_reports,public.klin_bug_reward_remainders from public,anon,authenticated;
grant select,insert,update on public.klin_bug_reports,public.klin_bug_reward_remainders to service_role;
create or replace function public.klin_submit_bug(p_user uuid,p_title text,p_details text,p_area text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_id uuid;
begin
 if p_user is null then raise exception 'Missing user';end if;
 perform pg_advisory_xact_lock(hashtextextended('klin-bug:'||p_user::text,0));
 if (select count(*) from public.klin_bug_reports where user_id=p_user and created_at>now()-interval '24 hours')>=5 then raise exception 'BUG_REPORT_LIMIT';end if;
 insert into public.klin_bug_reports(user_id,title,details,area) values(p_user,p_title,p_details,p_area) returning id into v_id;
 return v_id;
end;$$;
revoke all on function public.klin_submit_bug(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.klin_submit_bug(uuid,text,text,text) to service_role;
-- Trusted reviewer only. Canonical fingerprint identifies the underlying reproduced bug, not user text.
create or replace function public.klin_review_bug(p_report uuid,p_decision text,p_severity text,p_fingerprint text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.klin_bug_reports%rowtype; award integer; total integer; whole integer;
begin
 select * into r from public.klin_bug_reports where id=p_report for update;
 if not found then raise exception 'Report not found';end if;
 if r.status<>'pending' then return jsonb_build_object('status',r.status,'reward_cents',r.reward_cents);end if;
 if p_decision in ('rejected','duplicate') then
  update public.klin_bug_reports set status=p_decision,reviewed_at=now() where id=p_report;
  return jsonb_build_object('status',p_decision,'reward_cents',0);
 end if;
 if p_decision is distinct from 'verified' or p_fingerprint is null or p_fingerprint !~ '^[a-f0-9]{64}$' then raise exception 'Verified reproduction fingerprint required';end if;
 award:=case p_severity when 'minor' then 1 when 'low' then 100 when 'medium' then 500 when 'high' then 2500 when 'critical' then 15000 else null end;
 if award is null then raise exception 'Invalid severity';end if;
 perform pg_advisory_xact_lock(hashtextextended('klin-bug-fingerprint:'||p_fingerprint,0));
 if exists(select 1 from public.klin_bug_reports where status='verified' and fingerprint=p_fingerprint) then
  update public.klin_bug_reports set status='duplicate',reviewed_at=now() where id=p_report;
  return jsonb_build_object('status','duplicate','reward_cents',0);
 end if;
 insert into public.klin_bug_reward_remainders(user_id) values(r.user_id) on conflict do nothing;
 select cents+award into total from public.klin_bug_reward_remainders where user_id=r.user_id for update;
 whole:=total/100;
 if whole>0 then
  perform public.post_wallet_transaction(r.user_id,whole::bigint,'promotion','bug-report:'||r.id::text,'Verified bug report reward',null,jsonb_build_object('wallet_bucket','subscription','bug_report_id',r.id));
 end if;
 update public.klin_bug_reward_remainders set cents=total%100 where user_id=r.user_id;
 update public.klin_bug_reports set status='verified',severity=p_severity,reward_cents=award,fingerprint=p_fingerprint,reviewed_at=now() where id=p_report;
 return jsonb_build_object('status','verified','reward_cents',award,'wallet_gems_added',whole,'pending_cents',total%100);
end;$$;
revoke all on function public.klin_review_bug(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.klin_review_bug(uuid,text,text,text) to service_role;
commit;
