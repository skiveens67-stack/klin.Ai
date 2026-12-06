-- Dedicated private synthetic QA evidence bucket. No public/anon/authenticated object policies.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('klin-qa-private-evidence','klin-qa-private-evidence',false,20971520,array['video/webm','video/mp4','image/png','application/json'])
on conflict (id) do nothing;
