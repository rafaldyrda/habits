-- Pausing habits, and cheers between group members.

-- ---------- Pauses ----------

-- One row per pause. A pause covers start_day to end_day; no end_day means "until resumed".
-- Resuming sets end_day to yesterday (or to the day before start_day when resumed the same day).
create table public.habit_pauses (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  start_day date not null,
  end_day date,
  created_at timestamptz not null default now(),
  check (end_day is null or end_day >= start_day - 1)
);
create index habit_pauses_habit on public.habit_pauses (habit_id, start_day);
create index habit_pauses_user on public.habit_pauses (user_id);

alter table public.habit_pauses enable row level security;
create policy habit_pauses_select_own on public.habit_pauses
  for select to authenticated using (user_id = (select auth.uid()));
create policy habit_pauses_insert_own on public.habit_pauses
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid())));
create policy habit_pauses_update_own on public.habit_pauses
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.habit_pauses from anon, authenticated;
grant select on public.habit_pauses to authenticated;
grant insert (habit_id, user_id, start_day, end_day) on public.habit_pauses to authenticated;
grant update (end_day) on public.habit_pauses to authenticated;
grant all on public.habit_pauses to service_role;

-- Group percentages and the group streak pass over paused days, the same way they pass over skipped days.

CREATE OR REPLACE FUNCTION public.group_progress(today date)
 RETURNS TABLE(user_id uuid, display_name text, day_pct integer, week_pct integer, month_pct integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      and not exists (
        select 1 from public.habit_pauses hp
        where hp.habit_id = h.id and g.day::date between hp.start_day and coalesce(hp.end_day, 'infinity'::date)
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
           floor(wk.n * (wk.to_day - wk.from_day + 1
             - (select count(*) from generate_series(wk.from_day::timestamp, wk.to_day::timestamp, interval '1 day') pd(day)
                 where exists (select 1 from public.habit_pauses hp
                                where hp.habit_id = wk.habit_id
                                  and pd.day::date between hp.start_day and coalesce(hp.end_day, 'infinity'::date)))
             ) / 7.0)::int as expected,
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
$function$;

CREATE OR REPLACE FUNCTION public.group_streaks(today date)
 RETURNS TABLE(group_id uuid, current_streak integer, best_streak integer, kept_today integer, sharing_today integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare
  t date := case when abs(today - current_date) <= 1 then today else current_date end;
  from_day date := t - 399;
  g record;
  d record;
  run integer;
  best integer;
  kept_count integer;
  sharing_count integer;
begin
  for g in
    select gm.group_id as gid from public.group_members gm where gm.user_id = (select auth.uid())
  loop
    run := 0;
    best := 0;
    kept_count := 0;
    sharing_count := 0;
    for d in
      with members as (
        select gm.user_id, greatest(gm.joined_at::date, p.share_since) as since
        from public.group_members gm
        join public.profiles p on p.id = gm.user_id
        where gm.group_id = g.gid and p.share_progress and p.share_since is not null
      ),
      days as (
        select gs::date as day
        from generate_series(from_day::timestamp, t::timestamp, interval '1 day') gs
      ),
      slots as (
        select h.user_id, h.id as habit_id, dd.day
        from members m
        join public.habits h on h.user_id = m.user_id and h.archived_at is null and h.times_per_week is null
        join days dd on dd.day >= h.start_date and dd.day >= m.since
                    and extract(dow from dd.day)::smallint = any (h.days)
        where not exists (
          select 1 from public.checkins k
          where k.habit_id = h.id and k.day = dd.day and k.status = 'skipped'
        )
        and not exists (
          select 1 from public.habit_pauses hp
          where hp.habit_id = h.id and dd.day between hp.start_day and coalesce(hp.end_day, 'infinity'::date)
        )
        union
        select c.user_id, c.habit_id, c.day
        from members m
        join public.habits h on h.user_id = m.user_id and h.archived_at is null
        join public.checkins c on c.habit_id = h.id and c.status = 'done'
                              and c.day between from_day and t and c.day >= m.since
      ),
      per_member as (
        select s.user_id, s.day, count(*) as planned, count(c.habit_id) as done
        from slots s
        left join public.checkins c on c.habit_id = s.habit_id and c.day = s.day and c.status = 'done'
        group by s.user_id, s.day
      )
      select dd.day,
             (select count(*) from members m where m.since <= dd.day)::integer as active,
             count(pm.user_id)::integer as with_plans,
             (count(pm.user_id) filter (where pm.done >= 0.6 * pm.planned))::integer as kept
      from days dd
      left join per_member pm on pm.day = dd.day
      group by dd.day
      order by dd.day
    loop
      if d.day = t then
        kept_count := d.kept;
        sharing_count := d.active;
      end if;
      if d.active < 2 then
        run := 0;
      elsif d.with_plans = 0 then
        null;
      elsif d.kept = d.with_plans then
        run := run + 1;
        best := greatest(best, run);
      elsif d.day < t then
        run := 0;
      end if;
    end loop;
    group_id := g.gid;
    current_streak := run;
    best_streak := best;
    kept_today := kept_count;
    sharing_today := sharing_count;
    return next;
  end loop;
end;
$function$;

-- ---------- Cheers ----------

create table public.cheers (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  unique (group_id, from_user, to_user, day),
  check (from_user <> to_user)
);
create index cheers_to on public.cheers (to_user, day);

alter table public.cheers enable row level security;
create policy cheers_select_mine on public.cheers
  for select to authenticated using (from_user = (select auth.uid()) or to_user = (select auth.uid()));

revoke all on public.cheers from anon, authenticated;
grant select (id, group_id, from_user, to_user, day, created_at) on public.cheers to authenticated;
grant all on public.cheers to service_role;

-- One cheer per person, per group, per day. Returns the new cheer's id, or null when it was already sent.
create or replace function public.send_cheer(p_group uuid, p_to uuid, p_today date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_day date := case when abs(p_today - current_date) <= 1 then p_today else current_date end;
  v_id uuid;
begin
  if v_me is null then raise exception 'You need to sign in first.'; end if;
  if v_me = p_to then raise exception 'You cannot cheer yourself on.'; end if;
  if not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = v_me)
     or not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = p_to) then
    raise exception 'You are not both in that group.';
  end if;
  insert into public.cheers (group_id, from_user, to_user, day)
  values (p_group, v_me, p_to, v_day)
  on conflict (group_id, from_user, to_user, day) do nothing
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.send_cheer(uuid, uuid, date) from public, anon;
grant execute on function public.send_cheer(uuid, uuid, date) to authenticated;

-- People can switch off the notification they get when someone cheers them on.
alter table public.reminder_settings add column cheer_push boolean not null default true;
grant insert (cheer_push) on public.reminder_settings to authenticated;
grant update (cheer_push) on public.reminder_settings to authenticated;
