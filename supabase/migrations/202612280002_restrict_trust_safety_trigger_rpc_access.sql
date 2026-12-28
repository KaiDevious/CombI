-- Restrict trigger-only SECURITY DEFINER functions from direct API/RPC execution.
-- Attached trigger functions execute through their triggers; clients do not need EXECUTE.
revoke all on function public.combi_enforce_dm_privacy() from public, anon, authenticated;
revoke all on function public.combi_enforce_friend_request_privacy() from public, anon, authenticated;
-- Retain helper execution for authenticated RLS use, but remove anonymous/public RPC access.
revoke all on function public.is_conversation_creator(uuid) from public, anon;
grant execute on function public.is_conversation_creator(uuid) to authenticated;
