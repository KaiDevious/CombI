-- Make private-profile settings apply to posts and their attached videos, not just profile rows.
drop policy if exists private_profile_post_visibility on public.posts;
create policy private_profile_post_visibility on public.posts
as restrictive for select to authenticated
using (
 author_id=(select auth.uid())
 or (
   kroup_id is not null
   and exists(select 1 from public.kroup_members km where km.kroup_id=posts.kroup_id and km.user_id=(select auth.uid()))
 )
 or (
   kroup_id is null
   and exists(select 1 from public.profiles p where p.id=posts.author_id and p.profile_visibility='public')
 )
);
