create table public.klin_test_submissions (
 id uuid primary key default gen_random_uuid(),
 owner_user_id uuid not null references auth.users(id) on delete cascade,
 project_id uuid not null references public.creator_projects(id) on delete cascade,
 title text not null check (char_length(title) between 1 and 120),
 project_type text not null check (project_type in ('website','app','game','music','image','video','other')),
 preview_url text not null check (char_length(preview_url) between 12 and 2048 and preview_url ~ '^https://[^[:space:]]+$'),
 description text not null default '' check (char_length(description)<=2000),
 review_status text not null default 'pending' check (review_status in ('pending','approved','rejected')),
 withdrawn boolean not null default false,
 creator_decision text not null default 'undecided' check (creator_decision in ('undecided','revise','request_publish')),
 created_at timestamptz not null default now()
);
create index klin_test_submissions_owner_idx on public.klin_test_submissions(owner_user_id);
create index klin_test_submissions_project_idx on public.klin_test_submissions(project_id);
create index klin_test_submissions_feed_idx on public.klin_test_submissions(review_status,withdrawn,created_at desc);
create table public.klin_test_reviews (
 id uuid primary key default gen_random_uuid(),
 submission_id uuid not null references public.klin_test_submissions(id) on delete cascade,
 reviewer_user_id uuid not null references auth.users(id) on delete cascade,
 rating integer not null check (rating between 1 and 5),
 feedback text not null check (char_length(feedback) between 1 and 2000),
 created_at timestamptz not null default now(),
 unique(submission_id,reviewer_user_id)
);
create index klin_test_reviews_reviewer_idx on public.klin_test_reviews(reviewer_user_id);
alter table public.klin_test_submissions enable row level security;
alter table public.klin_test_reviews enable row level security;
revoke all on public.klin_test_submissions, public.klin_test_reviews from anon, authenticated;
grant select on public.klin_test_submissions, public.klin_test_reviews to authenticated;
grant insert (owner_user_id,project_id,title,project_type,preview_url,description) on public.klin_test_submissions to authenticated;
grant update (withdrawn,creator_decision) on public.klin_test_submissions to authenticated;
grant insert (submission_id,reviewer_user_id,rating,feedback) on public.klin_test_reviews to authenticated;
grant all on public.klin_test_submissions,public.klin_test_reviews to service_role;
create policy klin_test_submissions_read on public.klin_test_submissions for select to authenticated using ((select auth.uid())=owner_user_id or (review_status='approved' and not withdrawn));
create policy klin_test_submissions_create on public.klin_test_submissions for insert to authenticated with check ((select auth.uid())=owner_user_id and review_status='pending' and not withdrawn and creator_decision='undecided' and exists(select 1 from public.creator_projects p where p.id=project_id and p.owner_user_id=(select auth.uid()) and p.title=title and p.project_type=project_type));
create policy klin_test_submissions_decide on public.klin_test_submissions for update to authenticated using ((select auth.uid())=owner_user_id) with check ((select auth.uid())=owner_user_id);
create policy klin_test_reviews_read on public.klin_test_reviews for select to authenticated using ((select auth.uid())=reviewer_user_id or exists(select 1 from public.klin_test_submissions s where s.id=submission_id and s.owner_user_id=(select auth.uid())));
create policy klin_test_reviews_create on public.klin_test_reviews for insert to authenticated with check ((select auth.uid())=reviewer_user_id and exists(select 1 from public.klin_test_submissions s where s.id=submission_id and s.owner_user_id<>(select auth.uid()) and s.review_status='approved' and not s.withdrawn));
