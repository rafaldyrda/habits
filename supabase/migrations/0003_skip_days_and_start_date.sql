-- Feature 1: fix past days and skip days.
-- A check-in is now either "done" or "skipped", and every habit has a start
-- date so earlier days can be filled in. Additions only: existing rows keep working.

alter table public.checkins
  add column status text not null default 'done' check (status in ('done', 'skipped'));

alter table public.habits add column start_date date;
update public.habits set start_date = (created_at at time zone 'utc')::date;
alter table public.habits
  alter column start_date set not null,
  alter column start_date set default current_date;

-- Turning a skip into a done day (and back) is an update.
create policy "checkins_update_own" on public.checkins for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid()))
  );
grant update on public.checkins to authenticated;

-- Group percentages: count from each habit's start date and leave skipped days
-- out of both the planned and the done totals.
create or replace function public.group_progress(today date)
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
    -- Every day a habit was planned and not skipped ...
    select h.user_id, h.id as habit_id, g.day::date as day
    from public.habits h
    join visible v on v.id = h.user_id
    cross join r
    cross join lateral generate_series(least(r.week_start, r.month_start)::timestamp, r.t::timestamp, interval '1 day') as g(day)
    where h.archived_at is null
      and g.day::date >= h.start_date
      and extract(dow from g.day)::smallint = any (h.days)
      and not exists (
        select 1 from public.checkins k
        where k.habit_id = h.id and k.day = g.day::date and k.status = 'skipped'
      )
    union
    -- ... plus any day it was done anyway.
    select c.user_id, c.habit_id, c.day
    from public.checkins c
    join public.habits h on h.id = c.habit_id and h.archived_at is null
    join visible v on v.id = c.user_id
    cross join r
    where c.status = 'done'
      and c.day between least(r.week_start, r.month_start) and r.t
  ),
  scored as (
    select s.user_id, s.day, (c.habit_id is not null) as done
    from slots s
    left join public.checkins c on c.habit_id = s.habit_id and c.day = s.day and c.status = 'done'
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
