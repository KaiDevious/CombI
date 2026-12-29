-- CombI free activity rewards and cosmetic shop
create table if not exists public.combi_token_ledger (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 amount integer not null check (amount <> 0),
 reason text not null,
 event_key text not null unique,
 created_at timestamptz not null default now()
);
create table if not exists public.combi_shop_items (
 id text primary key,
 name text not null,
 description text not null default '',
 item_type text not null check (item_type in ('frame','tag')),
 price integer not null check (price >= 0),
 preview text not null default '',
 category text not null default 'standard',
 active boolean not null default true
);
create table if not exists public.combi_shop_inventory (
 user_id uuid not null references auth.users(id) on delete cascade,
 item_id text not null references public.combi_shop_items(id),
 purchased_at timestamptz not null default now(),
 equipped boolean not null default false,
 primary key(user_id,item_id)
);
alter table public.combi_token_ledger enable row level security;
alter table public.combi_shop_items enable row level security;
alter table public.combi_shop_inventory enable row level security;
revoke all on public.combi_token_ledger, public.combi_shop_items, public.combi_shop_inventory from anon;
grant select on public.combi_token_ledger, public.combi_shop_items, public.combi_shop_inventory to authenticated;
grant insert, update, delete on public.combi_shop_inventory to authenticated;
create policy "Read own token ledger" on public.combi_token_ledger for select to authenticated using ((select auth.uid())=user_id);
create policy "Read active shop items" on public.combi_shop_items for select to authenticated using (active);
create policy "Read own shop inventory" on public.combi_shop_inventory for select to authenticated using ((select auth.uid())=user_id);
-- Inventory writes are only performed by the purchase/equip RPCs.
revoke insert, update, delete on public.combi_shop_inventory from authenticated;
insert into public.combi_shop_items(id,name,description,item_type,price,preview,category) values
('frame-violet','Violet Glow','A soft violet profile frame.','frame',80,'💜','standard'),
('frame-aurora','Aurora','A shifting aurora-inspired frame.','frame',180,'🌌','standard'),
('frame-prism','Prism','A bright multi-colour frame.','frame',240,'🔮','standard'),
('tag-creator','Creator','A little badge for people who make things.','tag',60,'✦','standard'),
('tag-helper','Helpful','For the people who keep the community welcoming.','tag',90,'✧','standard'),
('tag-og','Day One','A classic community tag.','tag',150,'★','standard'),
('pride-rainbow','Rainbow Pride','Celebrate LGBTQ+ pride.','tag',80,'🏳️‍🌈','pride'),
('pride-trans','Trans Pride','Trans pride colours.','tag',80,'🏳️‍⚧️','pride'),
('pride-bi','Bi Pride','Bisexual pride colours.','tag',80,'💗💜💙','pride'),
('pride-pan','Pan Pride','Pansexual pride colours.','tag',80,'💗💛💙','pride'),
('pride-ace','Ace Pride','Asexual pride colours.','tag',80,'🖤🩶🤍💜','pride'),
('pride-nb','Nonbinary Pride','Nonbinary pride colours.','tag',80,'💛🤍💜🖤','pride')
on conflict(id) do update set name=excluded.name,description=excluded.description,item_type=excluded.item_type,price=excluded.price,preview=excluded.preview,category=excluded.category,active=true;
create or replace function public.combi_award_activity_tokens()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid; points integer; key text; today_total integer;
begin
 if tg_table_name='posts' then uid:=new.author_id; points:=5; key:='post:'||new.id;
 elsif tg_table_name='post_comments' then uid:=new.author_id; points:=2; key:='comment:'||new.id;
 elsif tg_table_name='post_likes' then uid:=new.user_id; points:=1; key:='like:'||new.post_id||':'||new.user_id;
 elsif tg_table_name='post_reactions' then uid:=new.user_id; points:=1; key:='reaction:'||new.post_id||':'||new.user_id;
 elsif tg_table_name='poll_votes' then uid:=new.user_id; points:=2; key:='pollvote:'||new.poll_id||':'||new.user_id;
 elsif tg_table_name='follows' then uid:=new.follower_id; points:=2; key:='follow:'||new.follower_id||':'||new.following_id;
 else return new; end if;
 if uid is null then return new; end if;
 select coalesce(sum(amount),0) into today_total from public.combi_token_ledger where user_id=uid and amount>0 and created_at>=date_trunc('day',now());
 if today_total>=100 then return new; end if;
 points:=least(points,100-today_total);
 insert into public.combi_token_ledger(user_id,amount,reason,event_key)
 values(uid,points,tg_table_name,key) on conflict(event_key) do nothing;
 return new;
end $$;
drop trigger if exists combi_reward_post on public.posts;
create trigger combi_reward_post after insert on public.posts for each row execute function public.combi_award_activity_tokens();
drop trigger if exists combi_reward_comment on public.post_comments;
create trigger combi_reward_comment after insert on public.post_comments for each row execute function public.combi_award_activity_tokens();
drop trigger if exists combi_reward_like on public.post_likes;
create trigger combi_reward_like after insert on public.post_likes for each row execute function public.combi_award_activity_tokens();
drop trigger if exists combi_reward_reaction on public.post_reactions;
create trigger combi_reward_reaction after insert on public.post_reactions for each row execute function public.combi_award_activity_tokens();
drop trigger if exists combi_reward_poll_vote on public.poll_votes;
create trigger combi_reward_poll_vote after insert on public.poll_votes for each row execute function public.combi_award_activity_tokens();
drop trigger if exists combi_reward_follow on public.follows;
create trigger combi_reward_follow after insert on public.follows for each row execute function public.combi_award_activity_tokens();
create or replace function public.combi_shop_purchase(p_item_id text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); item public.combi_shop_items%rowtype; balance integer;
begin
 if uid is null then raise exception 'Sign in required'; end if;
 select * into item from public.combi_shop_items where id=p_item_id and active for share;
 if not found then raise exception 'Item unavailable'; end if;
 if exists(select 1 from public.combi_shop_inventory where user_id=uid and item_id=p_item_id) then raise exception 'Already owned'; end if;
 select coalesce(sum(amount),0) into balance from public.combi_token_ledger where user_id=uid;
 if balance<item.price then raise exception 'Not enough tokens'; end if;
 insert into public.combi_token_ledger(user_id,amount,reason,event_key) values(uid,item.price*-1,'shop_purchase','purchase:'||uid||':'||p_item_id);
 insert into public.combi_shop_inventory(user_id,item_id) values(uid,p_item_id);
 return jsonb_build_object('success',true,'balance',balance-item.price);
end $$;
create or replace function public.combi_shop_equip(p_item_id text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); typ text;
begin
 if uid is null then raise exception 'Sign in required'; end if;
 select i.item_type into typ from public.combi_shop_inventory v join public.combi_shop_items i on i.id=v.item_id where v.user_id=uid and v.item_id=p_item_id;
 if typ is null then raise exception 'You do not own this item'; end if;
 update public.combi_shop_inventory v set equipped=false from public.combi_shop_items i where v.user_id=uid and v.equipped and i.id=v.item_id and i.item_type=typ;
 update public.combi_shop_inventory set equipped=true where user_id=uid and item_id=p_item_id;
end $$;
revoke all on function public.combi_shop_purchase(text),public.combi_shop_equip(text) from public,anon;
grant execute on function public.combi_shop_purchase(text),public.combi_shop_equip(text) to authenticated;

-- Public profiles may display equipped cosmetics; un-equipped inventory stays private.
drop policy if exists "Read own shop inventory" on public.combi_shop_inventory;
create policy "Read own and publicly equipped cosmetics" on public.combi_shop_inventory
for select to authenticated using ((select auth.uid())=user_id or equipped=true);
