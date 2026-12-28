-- Basic server-side rate limit for friend requests: 10 per sender per hour.
create or replace function private.limit_friend_request_rate()
returns trigger language plpgsql security definer
set search_path=public,private,pg_temp
as $$
declare recent_count integer;
begin
 if new.status<>'pending' then return new; end if;
 select count(*) into recent_count from public.friend_requests
 where sender_id=new.sender_id and created_at>now()-interval '1 hour';
 if recent_count>=10 then
   raise exception 'Friend request limit reached. Try again later.' using errcode='P0001';
 end if;
 return new;
end $$;
revoke all on function private.limit_friend_request_rate() from public,anon,authenticated;
drop trigger if exists friend_request_rate_limit on public.friend_requests;
create trigger friend_request_rate_limit before insert on public.friend_requests
for each row execute function private.limit_friend_request_rate();
