-- Groups now show only completion percentages, never the habits themselves.
-- Habits and check-ins go back to being readable by their owner alone, and
-- sharing becomes one switch per person instead of one per habit.

drop policy "habits_select" on public.habits;
drop policy "checkins_select" on public.checkins;

create policy "habits_select_own" on public.habits for select to authenticated
  using (user_id = (select auth.uid()));
create policy "checkins_select_own" on public.checkins for select to authenticated
  using (user_id = (select auth.uid()));

alter table public.habits drop column shared;

alter table public.profiles add column share_progress boolean not null default false;

-- Completion percentages for the caller and for group members who share their
-- progress: today, this week so far (from Monday) and this month so far.
-- A percentage is null when nothing was planned in that period.
-- `today` is the caller's local date; it is only accepted within a day of the
-- server's date.
create function public.group_progress(today date)
returns table (user_id uuid, display_name text, day_pct integer, week_pct integer, month_pct integer)
language sql stable security definer set search_path = ''
as $$
  with r as (
    select t,
           t - (extract(isodow from t)::int - 1) as week_start,
           date_trunc('month', t)::date as month_start
    from (select case when abs(today - current_date) <= 1 then today else current_date end as t) x
  ),
  mates as (
    select distinct b.user_id
    from public.group_members a
    join public.group_members b on a.group_id = b.group_id
    where a.user_id = (select auth.uid())
  ),
  visible as (
    select p.id, p.display_name
    from public.profiles p
    where p.id = (select auth.uid())
       or (p.share_progress and p.id in (select m.user_id from mates m))
  ),
  slots as (
    -- Every day a habit was planned ...
    select h.user_id, h.id as habit_id, g.day::date as day
    from public.habits h
    join visible v on v.id = h.user_id
    cross join r
    cross join lateral generate_series(least(r.week_start, r.month_start)::timestamp, r.t::timestamp, interval '1 day') as g(day)
    where h.archived_at is null
      and g.day::date >= (h.created_at at time zone 'utc')::date
      and extract(dow from g.day)::smallint = any (h.days)
    union
    -- ... plus any day it was done anyway.
    select c.user_id, c.habit_id, c.day
    from public.checkins c
    join public.habits h on h.id = c.habit_id and h.archived_at is null
    join visible v on v.id = c.user_id
    cross join r
    where c.day between least(r.week_start, r.month_start) and r.t
  ),
  scored as (
    select s.user_id, s.day, (c.habit_id is not null) as done
    from slots s
    left join public.checkins c on c.habit_id = s.habit_id and c.day = s.day
  )
  select v.id,
         v.display_name,
         round(100.0 * count(*) filter (where sc.done and sc.day = r.t)
               / nullif(count(*) filter (where sc.day = r.t), 0))::integer,
         round(100.0 * count(*) filter (where sc.done and sc.day >= r.week_start)
               / nullif(count(*) filter (where sc.day >= r.week_start), 0))::integer,
         round(100.0 * count(*) filter (where sc.done and sc.day >= r.month_start)
               / nullif(count(*) filter (where sc.day >= r.month_start), 0))::integer
  from visible v
  cross join r
  left join scored sc on sc.user_id = v.id
  group by v.id, v.display_name, r.t, r.week_start, r.month_start;
$$;

revoke all on function public.group_progress(date) from public, anon;
grant execute on function public.group_progress(date) to authenticated;
