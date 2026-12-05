begin;
alter table public.klin_qa_messages add column if not exists model_attempted_at timestamptz, add column if not exists model_reply_provider text check(model_reply_provider is null or model_reply_provider='gemini');
grant update(model_attempted_at,model_reply_provider) on public.klin_qa_messages to service_role;
commit;
