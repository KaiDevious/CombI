-- CombI trust and safety foundation. Applied to Supabase project pcbkzlrbdmhwajylccjl.
-- This migration creates user-controlled privacy settings, block/friend request records,
-- reporting/moderation/appeal metadata, content labels, account requests and security events.
-- Operational fulfillment (moderation staff, export/deletion worker, automated classifiers) is separate.

create table if not exists public.privacy_settings (
 user_id uuid primary key references auth.users(id) on delete cascade,
 profile_visibility text not null default 'public' check(profile_visibility in ('public','private')),
 friend_request_policy text not null default 'everyone' check(friend_request_policy in ('everyone','following','nobody')),
 dm_policy text not null default 'everyone' check(dm_policy in ('everyone','following','nobody')),
 show_online_status boolean not null default false,
 updated_at timestamptz not null default now()
);
create table if not exists public.user_blocks (
 blocker_id uuid not null references auth.users(id) on delete cascade,
 blocked_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(blocker_id,blocked_id), check(blocker_id<>blocked_id)
);
create table if not exists public.friend_requests (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted','declined','cancelled')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(sender_id<>recipient_id), unique(sender_id,recipient_id)
);
create table if not exists public.content_reports (
 id uuid primary key default gen_random_uuid(), reporter_id uuid not null references auth.users(id) on delete cascade,
 target_type text not null check(target_type in ('user','post','video','kroup','message')), target_id uuid not null,
 reason text not null check(reason in ('spam','harassment','impersonation','scam','sexual_content','minor_safety','violence','hate','privacy','other')),
 details text check(char_length(details)<=2000), status text not null default 'submitted' check(status in ('submitted','reviewing','actioned','dismissed','appealed')), created_at timestamptz not null default now()
);
create table if not exists public.moderation_actions (
 id uuid primary key default gen_random_uuid(), subject_user_id uuid not null references auth.users(id) on delete cascade,
 moderator_id uuid references auth.users(id) on delete set null, report_id uuid references public.content_reports(id) on delete set null,
 target_type text not null check(target_type in ('user','post','video','kroup','message')), target_id uuid not null,
 action text not null check(action in ('warning','content_removed','content_limited','account_suspended','account_banned','no_violation')),
 reason text not null, policy_reference text, created_at timestamptz not null default now()
);
create table if not exists public.moderation_appeals (
 id uuid primary key default gen_random_uuid(), action_id uuid not null references public.moderation_actions(id) on delete cascade,
 appellant_id uuid not null references auth.users(id) on delete cascade, explanation text not null check(char_length(explanation) between 10 and 3000),
 status text not null default 'submitted' check(status in ('submitted','reviewing','upheld','overturned')), reviewer_note text, created_at timestamptz not null default now(), reviewed_at timestamptz, unique(action_id,appellant_id)
);
create table if not exists public.content_labels (
 id uuid primary key default gen_random_uuid(), target_type text not null check(target_type in ('post','video','kroup')), target_id uuid not null,
 label text not null check(label in ('nsfw','sensitive','spoiler','graphic')), applied_by uuid references auth.users(id) on delete set null,
 reviewed boolean not null default false, created_at timestamptz not null default now(), unique(target_type,target_id,label)
);
create table if not exists public.account_requests (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 request_type text not null check(request_type in ('export','deletion')), status text not null default 'requested' check(status in ('requested','processing','ready','completed','failed')),
 created_at timestamptz not null default now(), completed_at timestamptz
);
create table if not exists public.security_events (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 event_type text not null check(event_type in ('login_notice','password_changed','mfa_enrolled','mfa_removed','session_revoked','account_export_requested','account_deletion_requested')),
 metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);

create index if not exists content_reports_status_created_idx on public.content_reports(status,created_at desc);
create index if not exists moderation_actions_subject_created_idx on public.moderation_actions(subject_user_id,created_at desc);
create index if not exists moderation_appeals_user_created_idx on public.moderation_appeals(appellant_id,created_at desc);
create index if not exists security_events_user_created_idx on public.security_events(user_id,created_at desc);
create index if not exists friend_requests_recipient_status_idx on public.friend_requests(recipient_id,status,created_at desc);

do $$
declare t text;
begin
 foreach t in array array['privacy_settings','user_blocks','friend_requests','content_reports','moderation_actions','moderation_appeals','content_labels','account_requests','security_events'] loop
  execute format('alter table public.%I enable row level security',t);
 end loop;
end $$;

create policy privacy_settings_self_select on public.privacy_settings for select to authenticated using(user_id=auth.uid());
create policy privacy_settings_self_insert on public.privacy_settings for insert to authenticated with check(user_id=auth.uid());
create policy privacy_settings_self_update on public.privacy_settings for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy user_blocks_self_all on public.user_blocks for all to authenticated using(blocker_id=auth.uid()) with check(blocker_id=auth.uid());
create policy friend_requests_participant_select on public.friend_requests for select to authenticated using(sender_id=auth.uid() or recipient_id=auth.uid());
create policy friend_requests_sender_insert on public.friend_requests for insert to authenticated with check(sender_id=auth.uid() and status='pending');
create policy friend_requests_recipient_update on public.friend_requests for update to authenticated using(recipient_id=auth.uid() and status='pending') with check(recipient_id=auth.uid() and status in ('accepted','declined'));
create policy friend_requests_sender_cancel on public.friend_requests for delete to authenticated using(sender_id=auth.uid() and status='pending');
create policy reports_insert_self on public.content_reports for insert to authenticated with check(reporter_id=auth.uid() and status='submitted');
create policy reports_read_own on public.content_reports for select to authenticated using(reporter_id=auth.uid());
create policy moderation_actions_read_subject on public.moderation_actions for select to authenticated using(subject_user_id=auth.uid());
create policy appeals_insert_self on public.moderation_appeals for insert to authenticated with check(appellant_id=auth.uid() and exists(select 1 from public.moderation_actions a where a.id=action_id and a.subject_user_id=auth.uid()));
create policy appeals_read_own on public.moderation_appeals for select to authenticated using(appellant_id=auth.uid());
create policy content_labels_read on public.content_labels for select to authenticated using(true);
create policy account_requests_self_select on public.account_requests for select to authenticated using(user_id=auth.uid());
create policy account_requests_self_insert on public.account_requests for insert to authenticated with check(user_id=auth.uid() and status='requested');
create policy security_events_self_select on public.security_events for select to authenticated using(user_id=auth.uid());

create or replace function public.combi_enforce_dm_privacy()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare sender uuid; policy text;
begin
 select created_by into sender from public.conversations where id=new.conversation_id;
 if sender is null or sender=new.user_id then return new; end if;
 if exists(select 1 from public.user_blocks b where (b.blocker_id=new.user_id and b.blocked_id=sender) or (b.blocker_id=sender and b.blocked_id=new.user_id)) then raise exception 'This account cannot be added to the conversation due to privacy settings.'; end if;
 select dm_policy into policy from public.privacy_settings where user_id=new.user_id;
 policy:=coalesce(policy,'everyone');
 if policy='nobody' then raise exception 'This user does not accept direct messages.'; end if;
 if policy='following' and not exists(select 1 from public.follows f where f.follower_id=new.user_id and f.following_id=sender) then raise exception 'This user only accepts messages from accounts they follow.'; end if;
 return new;
end $$;
create trigger combi_enforce_dm_privacy before insert on public.conversation_members for each row execute function public.combi_enforce_dm_privacy();

create or replace function public.combi_enforce_friend_request_privacy()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare policy text;
begin
 if exists(select 1 from public.user_blocks b where (b.blocker_id=new.sender_id and b.blocked_id=new.recipient_id) or (b.blocker_id=new.recipient_id and b.blocked_id=new.sender_id)) then raise exception 'Friend request blocked by account privacy settings.'; end if;
 select friend_request_policy into policy from public.privacy_settings where user_id=new.recipient_id;
 policy:=coalesce(policy,'everyone');
 if policy='nobody' then raise exception 'This user does not accept friend requests.'; end if;
 if policy='following' and not exists(select 1 from public.follows f where f.follower_id=new.recipient_id and f.following_id=new.sender_id) then raise exception 'This user only accepts friend requests from accounts they follow.'; end if;
 return new;
end $$;
create trigger combi_enforce_friend_request_privacy before insert on public.friend_requests for each row execute function public.combi_enforce_friend_request_privacy();

insert into public.privacy_settings(user_id,profile_visibility)
select id,profile_visibility from public.profiles on conflict(user_id) do nothing;
