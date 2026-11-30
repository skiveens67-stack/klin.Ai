revoke all on public.klin_plugin_connections,public.klin_plugin_sends from public,anon,authenticated,service_role;
revoke execute on function public.klin_reserve_plugin_send(uuid,uuid) from public,anon,authenticated,service_role;
