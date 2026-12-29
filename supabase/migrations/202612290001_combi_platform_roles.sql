-- CombI platform roles. Only the signed-in account can read its own role.
create table if not exists public.platform_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','developer','moderator')),
  created_at timestamptz not null default now()
);
alter table public.platform_roles enable row level security;
revoke all on public.platform_roles from anon;
grant select on public.platform_roles to authenticated;
drop policy if exists "Users can read their own platform role" on public.platform_roles;
create policy "Users can read their own platform role"
  on public.platform_roles for select to authenticated
  using ((select auth.uid()) = user_id);
insert into public.platform_roles(user_id, role)
values ('26e5c727-0d4d-4f4a-8fa3-f6914ccfc646','owner')
on conflict (user_id) do update set role = excluded.role;
