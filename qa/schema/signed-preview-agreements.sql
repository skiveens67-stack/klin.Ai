-- Staged only; verify on isolated database before applying and deploying the new gate.
begin;
alter table public.klin_preview_acceptances add column if not exists signed_name text;
alter table public.klin_preview_acceptances add column if not exists agreement_text text;
alter table public.klin_preview_acceptances add column if not exists agreement_sha256 text;
alter table public.klin_preview_acceptances add column if not exists electronic_consent boolean;
alter table public.klin_preview_acceptances add column if not exists privacy_acknowledged boolean;
alter table public.klin_preview_acceptances add column if not exists eligibility_confirmed boolean;
alter table public.klin_preview_acceptances enable row level security;
revoke insert,update,delete,truncate on public.klin_preview_acceptances from public,anon,authenticated;
grant select,insert on public.klin_preview_acceptances to service_role;
alter table public.klin_preview_acceptances add constraint klin_signed_preview_v3_check check (
 version <> '2026-12-05-v3-signed-preview' or (
 signed_name is not null and char_length(signed_name) between 2 and 160
 and agreement_text is not null and char_length(agreement_text)>0
 and agreement_sha256 is not null and agreement_sha256 ~ '^[a-f0-9]{64}$'
 and electronic_consent is true and privacy_acknowledged is true and eligibility_confirmed is true
 ));
commit;
