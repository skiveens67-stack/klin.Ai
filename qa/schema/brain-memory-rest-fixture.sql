-- Disposable GoTrue/PostgREST fixture only. The auth schema is installed by
-- GoTrue. Apply the reviewed Klin memory SQL separately after this fixture.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role authenticator login noinherit;
grant anon, authenticated to authenticator;
grant usage on schema public to anon, authenticated;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;

create table public.subscriptions (
  user_id uuid not null references auth.users(id),
  plan_code text not null,
  status text not null,
  current_period_end timestamptz
);
alter table public.subscriptions enable row level security;
grant select on public.subscriptions to authenticated;
create policy fixture_subscription_read on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
