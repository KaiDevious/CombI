-- CombI DM and group call signaling, membership-protected by conversation membership.
create or replace function private.is_conversation_member(p_conversation_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp
as $$ select exists(select 1 from public.conversation_members cm where cm.conversation_id=p_conversation_id and cm.user_id=(select auth.uid())) $$;
revoke all on function private.is_conversation_member(uuid) from public, anon;
grant execute on function private.is_conversation_member(uuid) to authenticated;
create table if not exists public.call_sessions (
 id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.conversations(id) on delete cascade,
 created_by uuid not null references auth.users(id) on delete cascade,
 call_type text not null check(call_type in ('voice','video')),
 status text not null default 'ringing' check(status in ('ringing','active','ended','declined','missed')),
 created_at timestamptz not null default now(), started_at timestamptz, ended_at timestamptz
);
create index if not exists call_sessions_conversation_created_idx on public.call_sessions(conversation_id,created_at desc);
create table if not exists public.call_participants (
 call_id uuid not null references public.call_sessions(id) on delete cascade,user_id uuid not null references auth.users(id) on delete cascade,
 state text not null default 'invited' check(state in ('invited','joined','declined','left')),joined_at timestamptz,left_at timestamptz,primary key(call_id,user_id)
);
create index if not exists call_participants_user_idx on public.call_participants(user_id,call_id);
create table if not exists public.call_signals (
 id bigint generated always as identity primary key,call_id uuid not null references public.call_sessions(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,recipient_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('offer','answer','ice','decline','leave','end')),payload jsonb not null default '{}'::jsonb,created_at timestamptz not null default now()
);
create index if not exists call_signals_recipient_idx on public.call_signals(recipient_id,call_id,id);
alter table public.call_sessions enable row level security;alter table public.call_participants enable row level security;alter table public.call_signals enable row level security;
revoke all on public.call_sessions,public.call_participants,public.call_signals from anon;
grant select,insert,update on public.call_sessions,public.call_participants to authenticated;grant select,insert on public.call_signals to authenticated;
drop policy if exists call_sessions_member_read on public.call_sessions;create policy call_sessions_member_read on public.call_sessions for select to authenticated using(private.is_conversation_member(conversation_id));
drop policy if exists call_sessions_member_insert on public.call_sessions;create policy call_sessions_member_insert on public.call_sessions for insert to authenticated with check(created_by=(select auth.uid()) and private.is_conversation_member(conversation_id));
drop policy if exists call_sessions_member_update on public.call_sessions;create policy call_sessions_member_update on public.call_sessions for update to authenticated using(private.is_conversation_member(conversation_id)) with check(private.is_conversation_member(conversation_id));
drop policy if exists call_participants_member_read on public.call_participants;create policy call_participants_member_read on public.call_participants for select to authenticated using(exists(select 1 from public.call_sessions cs where cs.id=call_id and private.is_conversation_member(cs.conversation_id)));
drop policy if exists call_participants_member_insert on public.call_participants;create policy call_participants_member_insert on public.call_participants for insert to authenticated with check(user_id=(select auth.uid()) or exists(select 1 from public.call_sessions cs where cs.id=call_id and cs.created_by=(select auth.uid()) and private.is_conversation_member(cs.conversation_id)));
drop policy if exists call_participants_self_update on public.call_participants;create policy call_participants_self_update on public.call_participants for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
drop policy if exists call_signals_sender_insert on public.call_signals;create policy call_signals_sender_insert on public.call_signals for insert to authenticated with check(sender_id=(select auth.uid()) and recipient_id<>(select auth.uid()) and exists(select 1 from public.call_sessions cs where cs.id=call_signals.call_id and private.is_conversation_member(cs.conversation_id)) and exists(select 1 from public.call_participants cp where cp.call_id=call_signals.call_id and cp.user_id=call_signals.recipient_id));
drop policy if exists call_signals_recipient_read on public.call_signals;create policy call_signals_recipient_read on public.call_signals for select to authenticated using(recipient_id=(select auth.uid()) or sender_id=(select auth.uid()));
