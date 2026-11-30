insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values ('klin-chat-files','klin-chat-files',false,26214400,array['application/octet-stream','text/plain','text/csv','application/json','application/pdf','image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','audio/mpeg','audio/wav','audio/mp4','application/zip','application/vnd.android.package-archive','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation']) on conflict (id) do nothing;
create table public.klin_chat_files (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 name text not null check(char_length(name) between 1 and 180),
 mime text not null,
 size_bytes integer not null check(size_bytes between 1 and 26214400),
 path text not null unique,
 status text not null default 'uploading' check(status in ('uploading','ready','deleted')),
 created_at timestamptz not null default now()
);
create index klin_chat_files_user_idx on public.klin_chat_files(user_id);
alter table public.klin_chat_files enable row level security;
revoke all on public.klin_chat_files from public,anon,authenticated;
grant all on public.klin_chat_files to service_role;
create function public.reserve_klin_chat_file(p_user uuid,p_name text,p_mime text,p_size integer) returns public.klin_chat_files language plpgsql set search_path=public as $$
declare f public.klin_chat_files; new_id uuid:=gen_random_uuid();
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 if (select coalesce(sum(size_bytes),0) from public.klin_chat_files where user_id=p_user and status<>'deleted')+p_size>262144000 or (select count(*) from public.klin_chat_files where user_id=p_user and status<>'deleted')>=100 then raise exception 'Storage quota reached'; end if;
 if (select count(*) from public.klin_chat_files where user_id=p_user and created_at>now()-interval '1 hour')>=30 then raise exception 'Upload rate limit reached'; end if;
 insert into public.klin_chat_files(id,user_id,name,mime,size_bytes,path) values(new_id,p_user,p_name,p_mime,p_size,p_user::text||'/'||new_id::text) returning * into f;
 return f;
end;$$;
revoke all on function public.reserve_klin_chat_file(uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.reserve_klin_chat_file(uuid,text,text,integer) to service_role;
