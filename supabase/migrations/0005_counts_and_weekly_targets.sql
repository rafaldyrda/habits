-- Feature 3: counts and weekly targets. Additions only.
-- A habit can have a daily amount to reach (target_count + unit) and can be
-- scheduled as "so many times a week" (times_per_week) instead of fixed weekdays.
-- A check-in can carry an amount; below the target its status is "partial".

alter table public.habits
  add column target_count numeric check (target_count > 0),
  add column unit text check (char_length(unit) <= 20),
  add column times_per_week smallint check (times_per_week between 1 and 7);

alter table public.checkins add column amount numeric check (amount >= 0);
alter table public.checkins drop constraint checkins_status_check;
alter table public.checkins
  add constraint checkins_status_check check (status in ('done', 'skipped', 'partial'));

-- Group percentages, now covering both shapes.
-- Fixed-day habits: every planned, unskipped day counts; done when the check-in is "done".
-- Weekly habits: each week counts up to its target. Part-way through a week only the
-- share of the target expected so far is counted, so nobody looks behind on a Monday,
-- and sessions done early are credited straight away. For "today", a weekly habit
-- counts only if it was done today.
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
    select h.user_id, h.id as habit_id, g.day::date as day
    from public.habits h
    join visible v on v.id = h.user_id
    cross join r
    cross join lateral generate_series(least(r.week_start, r.month_start)::timestamp, r.t::timestamp, interval '1 day') as g(day)
    where h.archived_at is null
      and h.times_per_week is null
      and g.day::date >= h.start_date
      and extract(dow from g.day)::smallint = any (h.days)
      and not exists (
        select 1 from public.checkins k
        where k.habit_id = h.id and k.day = g.day::date and k.status = 'skipped'
      )
    union
    select c.user_id, c.habit_id, c.day
    from public.checkins c
    join public.habits h on h.id = c.habit_id and h.archived_at is null and h.times_per_week is null
    join visible v on v.id = c.user_id
    cross join r
    where c.status = 'done'
      and c.day between least(r.week_start, r.month_start) and r.t
  ),
  fixed as (
    select s.user_id,
           count(*) filter (where s.day = r.t) as pd,
           count(*) filter (where c.habit_id is not null and s.day = r.t) as dd,
           count(*) filter (where s.day >= r.week_start) as pw,
           count(*) filter (where c.habit_id is not null and s.day >= r.week_start) as dw,
           count(*) filter (where s.day >= r.month_start) as pm,
           count(*) filter (where c.habit_id is not null and s.day >= r.month_start) as dm
    from slots s
    cross join r
    left join public.checkins c on c.habit_id = s.habit_id and c.day = s.day and c.status = 'done'
    group by s.user_id
  ),
  weeks as (
    select h.user_id, h.id as habit_id, h.times_per_week::int as n, r.t, r.week_start,
           w.wk::date as wk_start,
           greatest(w.wk::date, h.start_date) as from_day,
           least(w.wk::date + 6, r.t) as to_day
    from public.habits h
    join visible v on v.id = h.user_id
    cross join r
    cross join lateral generate_series(
      (least(r.week_start, r.month_start) - (extract(isodow from least(r.week_start, r.month_start))::int - 1))::timestamp,
      r.week_start::timestamp,
      interval '7 days') as w(wk)
    where h.archived_at is null
      and h.times_per_week is not null
      and h.start_date <= least(w.wk::date + 6, r.t)
  ),
  weekly_rows as (
    select wk.user_id, wk.wk_start, wk.week_start, wk.n,
           floor(wk.n * (wk.to_day - wk.from_day + 1) / 7.0)::int as expected,
           (select count(*) from public.checkins c
             where c.habit_id = wk.habit_id and c.status = 'done'
               and c.day between wk.wk_start and wk.to_day)::int as cnt,
           (select count(*) from public.checkins c
             where c.habit_id = wk.habit_id and c.status = 'done' and c.day = wk.t)::int as today_cnt
    from weeks wk
  ),
  weekly as (
    select w.user_id,
           sum(w.today_cnt) filter (where w.wk_start = w.week_start) as dd,
           sum(greatest(w.expected, least(w.cnt, w.n))) filter (where w.wk_start = w.week_start) as pw,
           sum(least(w.cnt, w.n)) filter (where w.wk_start = w.week_start) as dw,
           sum(greatest(w.expected, least(w.cnt, w.n))) as pm,
           sum(least(w.cnt, w.n)) as dm
    from weekly_rows w
    group by w.user_id
  )
  select v.id,
         v.display_name,
         round(100.0 * (coalesce(f.dd, 0) + coalesce(w.dd, 0))
               / nullif(coalesce(f.pd, 0) + coalesce(w.dd, 0), 0))::integer,
         round(100.0 * (coalesce(f.dw, 0) + coalesce(w.dw, 0))
               / nullif(coalesce(f.pw, 0) + coalesce(w.pw, 0), 0))::integer,
         round(100.0 * (coalesce(f.dm, 0) + coalesce(w.dm, 0))
               / nullif(coalesce(f.pm, 0) + coalesce(w.pm, 0), 0))::integer
  from visible v
  left join fixed f on f.user_id = v.id
  left join weekly w on w.user_id = v.id;
$$;
