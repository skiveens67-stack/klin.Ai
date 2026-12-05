begin;
create table if not exists public.klin_qa_owner_reports(run_id text primary key check(run_id ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}-[0-9]{3}Z$'),report jsonb not null,imported_by uuid not null references auth.users(id),imported_at timestamptz not null default now());
create table if not exists public.klin_qa_owner_revocations(run_id text not null references public.klin_qa_owner_reports(run_id),tester_id text not null check(tester_id ~ '^qa-(0[1-9]|[1-5][0-9])$'),original_digest text not null check(original_digest ~ '^[a-f0-9]{64}$'),reason text not null check(char_length(reason) between 1 and 1000),revoked_by uuid not null references auth.users(id),revoked_at timestamptz not null default now(),primary key(run_id,tester_id));
alter table public.klin_qa_owner_reports enable row level security;
alter table public.klin_qa_owner_revocations enable row level security;
revoke all on public.klin_qa_owner_reports,public.klin_qa_owner_revocations from public,anon,authenticated,service_role;
grant select,insert on public.klin_qa_owner_reports,public.klin_qa_owner_revocations to service_role;
commit;
