-- Move conversation ownership helper into a non-exposed schema and close anonymous-account access.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
create or replace function private.is_conversation_creator(p_conversation_id uuid)
returns boolean language sql stable security definer
set search_path=public,pg_temp as $function$
 select exists(select 1 from public.conversations c where c.id=p_conversation_id and c.created_by=(select auth.uid()));
$function$;
revoke all on function private.is_conversation_creator(uuid) from public, anon;
grant execute on function private.is_conversation_creator(uuid) to authenticated;
drop policy if exists "Only conversation creator adds members" on public.conversation_members;
create policy "Only conversation creator adds members" on public.conversation_members
for insert to authenticated with check(private.is_conversation_creator(conversation_id));
drop policy if exists "Users leave conversations" on public.conversation_members;
create policy "Users leave conversations" on public.conversation_members
for delete to authenticated using(user_id=(select auth.uid()) or private.is_conversation_creator(conversation_id));
drop function if exists public.is_conversation_creator(uuid);

do $$
declare t text;
begin
 foreach t in array array['privacy_settings','user_blocks','friend_requests','content_reports','moderation_actions','moderation_appeals','content_labels','account_requests','security_events'] loop
  execute format('drop policy if exists deny_anonymous_auth_access on public.%I',t);
  execute format('create policy deny_anonymous_auth_access on public.%I as restrictive for all to authenticated using ((select auth.jwt()->>''is_anonymous'') is distinct from ''true'') with check ((select auth.jwt()->>''is_anonymous'') is distinct from ''true'')',t);
 end loop;
end $$;
