-- Limit abusive report bursts without preventing normal safety reporting.
create or replace function private.limit_content_report_rate()
returns trigger language plpgsql security definer
set search_path=public,private,pg_temp
as $$
declare recent_count integer;
begin
 select count(*) into recent_count from public.content_reports
 where reporter_id=new.reporter_id and created_at>now()-interval '1 hour';
 if recent_count>=8 then
  raise exception 'Report limit reached. If someone is in immediate danger, contact local emergency services.' using errcode='P0001';
 end if;
 return new;
end $$;
revoke all on function private.limit_content_report_rate() from public,anon,authenticated;
drop trigger if exists content_report_rate_limit on public.content_reports;
create trigger content_report_rate_limit before insert on public.content_reports
for each row execute function private.limit_content_report_rate();
