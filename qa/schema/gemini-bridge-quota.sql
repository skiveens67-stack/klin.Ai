begin;
create table public.klin_qa_gemini_calls(
 day_utc date not null default ((now() at time zone 'UTC')::date),
 worker_id text not null check(worker_id ~ '^qa-(0[1-9]|[1-5][0-9])$'),
 stage text not null check(stage in ('plan','analyze')),
 run_id text not null check(run_id ~ '^[0-9]{1,24}$'),
 attempted_at timestamptz not null default now(),
 completed_at timestamptz,
 result jsonb check(result is null or jsonb_typeof(result)='object'),
 primary key(day_utc,worker_id,stage)
);
alter table public.klin_qa_gemini_calls enable row level security;
revoke all on public.klin_qa_gemini_calls from public,anon,authenticated,service_role;
grant insert(worker_id,stage,run_id),select,update(completed_at,result) on public.klin_qa_gemini_calls to service_role;
commit;
