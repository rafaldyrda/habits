-- How many habits each visible group mate has on their plan today. Same visibility rule as
-- group_progress: yourself, and mates who share their progress. Only a number is returned,
-- never which habits. Counts habits planned for the day that are not paused or skipped,
-- plus "any day this week" habits, so it matches what the person sees on their own Today screen.
create or replace function public.group_habit_counts(today date)
returns table(user_id uuid, habits_today integer)
language sql
stable security definer
set search_path to ''
as $function$
  with r as (
    select case when abs(today - current_date) <= 1 then today else current_date end as t
  ),
  mates as (
    select distinct b.user_id
    from public.group_members a
    join public.group_members b on a.group_id = b.group_id
    where a.user_id = (select auth.uid())
  ),
  visible as (
    select p.id
    from public.profiles p
    where p.id = (select auth.uid())
       or (p.share_progress and p.id in (select m.user_id from mates m))
  )
  select v.id, count(h.id)::int
  from visible v
  cross join r
  left join public.habits h
    on h.user_id = v.id
   and h.archived_at is null
   and h.start_date <= r.t
   and (h.times_per_week is not null or extract(dow from r.t)::smallint = any (h.days))
   and not exists (
     select 1 from public.checkins k
     where k.habit_id = h.id and k.day = r.t and k.status = 'skipped'
   )
   and not exists (
     select 1 from public.habit_pauses hp
     where hp.habit_id = h.id and r.t between hp.start_day and coalesce(hp.end_day, 'infinity'::date)
   )
  group by v.id;
$function$;

revoke all on function public.group_habit_counts(date) from public, anon;
grant execute on function public.group_habit_counts(date) to authenticated;
