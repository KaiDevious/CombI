create table if not exists public.account_bans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  moderator_id uuid not null references auth.users(id),
  reason text not null default '',
  created_at timestamptz not null default now()
);

alter table public.account_bans enable row level security;
revoke all on public.account_bans from anon;
grant select, insert, delete on public.account_bans to authenticated;

drop policy if exists account_bans_read_self on public.account_bans;
create policy account_bans_read_self on public.account_bans
for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists account_bans_owner_manage on public.account_bans;
create policy account_bans_owner_manage on public.account_bans
for all to authenticated
using (
  exists (
    select 1 from public.platform_roles r
    where r.user_id = (select auth.uid()) and r.role = 'owner'
  )
)
with check (
  exists (
    select 1 from public.platform_roles r
    where r.user_id = (select auth.uid()) and r.role = 'owner'
  )
  and not exists (
    select 1 from public.platform_roles target
    where target.user_id = account_bans.user_id and target.role = 'owner'
  )
  and account_bans.user_id <> (select auth.uid())
);
