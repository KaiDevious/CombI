create unique index if not exists content_labels_target_label_key on public.content_labels(target_type,target_id,label);
drop policy if exists content_labels_author_insert on public.content_labels;
create policy content_labels_author_insert on public.content_labels for insert to authenticated with check (
 applied_by=(select auth.uid()) and (
  (target_type='post' and exists(select 1 from public.posts p where p.id=target_id and p.author_id=(select auth.uid())))
  or
  (target_type='video' and exists(select 1 from public.videos v join public.posts p on p.id=v.post_id where v.id=target_id and p.author_id=(select auth.uid())))
 )
);
