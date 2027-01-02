-- A challenge's habit can now be set up like any other habit: build or quit, a "when" or an "instead",
-- done-or-not or a daily number, and either set days or so many times a week.

alter table public.challenges
  add column if not exists kind text not null default 'build' check (kind in ('build', 'quit')),
  add column if not exists cue text check (char_length(cue) <= 120),
  add column if not exists replacement text check (char_length(replacement) <= 120),
  add column if not exists target_count numeric check (target_count > 0),
  add column if not exists unit text check (char_length(unit) <= 20),
  add column if not exists times_per_week smallint check (times_per_week between 1 and 7);

-- Reads and checks the habit part of a challenge form.
create or replace function private.read_challenge_habit(p jsonb,
  out title text, out kind text, out cue text, out replacement text, out days smallint[],
  out times smallint, out target numeric, out unit text)
language plpgsql immutable set search_path = '' as $$
begin
  title := btrim(coalesce(p ->> 'title', ''));
  kind := coalesce(p ->> 'kind', 'build');
  if title = '' or char_length(title) > 120 then raise exception 'Give the challenge a name and a habit.'; end if;
  if kind not in ('build', 'quit') then raise exception 'Pick build or quit.'; end if;
  cue := case when kind = 'build' then nullif(left(btrim(coalesce(p ->> 'cue', '')), 120), '') end;
  replacement := case when kind = 'quit' then nullif(left(btrim(coalesce(p ->> 'replacement', '')), 120), '') end;
  times := case when kind = 'build' then (p ->> 'times_per_week')::smallint end;
  if times is not null and times not between 1 and 7 then raise exception 'Times a week must be between 1 and 7.'; end if;
  if times is not null then
    days := '{0,1,2,3,4,5,6}'::smallint[];
  else
    select coalesce(array_agg(distinct d::smallint order by d::smallint), '{}'::smallint[]) into days
      from jsonb_array_elements_text(case when jsonb_typeof(p -> 'days') = 'array' then p -> 'days' else '[]'::jsonb end) d;
    if cardinality(days) < 1 or not days <@ '{0,1,2,3,4,5,6}'::smallint[] then raise exception 'Pick at least one day.'; end if;
  end if;
  target := case when kind = 'build' then (p ->> 'target_count')::numeric end;
  if target is not null and target <= 0 then raise exception 'Type a daily target above 0.'; end if;
  unit := case when target is not null then nullif(left(btrim(coalesce(p ->> 'unit', '')), 20), '') end;
end $$;
revoke all on function private.read_challenge_habit(jsonb) from public, anon, authenticated;

-- Joining gives the person their own copy of the challenge's habit, with all of its settings.
create or replace function private.join_challenge_as(p_challenge uuid, p_user uuid, p_today date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ch public.challenges%rowtype;
  v_habit uuid;
begin
  select * into v_ch from public.challenges c where c.id = p_challenge;
  insert into public.habits (user_id, title, days, start_date, kind, cue, replacement, target_count, unit, times_per_week)
  values (p_user, v_ch.habit_title, v_ch.days, greatest(v_ch.start_day, p_today), v_ch.kind, v_ch.cue, v_ch.replacement,
          v_ch.target_count, v_ch.unit, v_ch.times_per_week)
  returning id into v_habit;
  insert into public.challenge_members (challenge_id, user_id, habit_id)
  values (p_challenge, p_user, v_habit);
end $$;
revoke all on function private.join_challenge_as(uuid, uuid, date) from public, anon, authenticated;

-- Starting a challenge with the full set of habit options. (start_challenge stays for older copies of the app.)
create or replace function public.start_challenge_with(p_group uuid, p_name text, p_habit jsonb, p_length integer, p_start date, p_today date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_today date := private.clamp_today(p_today);
  v_name text := btrim(coalesce(p_name, ''));
  v_h record;
  v_id uuid;
begin
  if v_me is null then raise exception 'You need to sign in first.'; end if;
  if not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = v_me) then
    raise exception 'You are not in that group.';
  end if;
  if v_name = '' then raise exception 'Give the challenge a name and a habit.'; end if;
  select * into v_h from private.read_challenge_habit(p_habit);
  if p_start is null or p_start < v_today or p_start > v_today + 60 then
    raise exception 'Pick a start day from today up to 60 days ahead.';
  end if;
  if p_length is null or p_length < 3 or p_length > 731 then
    raise exception 'A challenge lasts from 3 days up to two years.';
  end if;
  if (select count(*) from public.challenges c where c.group_id = p_group and c.end_day >= v_today and c.deleted_at is null) >= 10 then
    raise exception 'This group already has 10 challenges on the go.';
  end if;
  insert into public.challenges (group_id, created_by, name, habit_title, days, length_days, start_day, end_day,
                                 kind, cue, replacement, target_count, unit, times_per_week)
  values (p_group, v_me, v_name, v_h.title, v_h.days, p_length, p_start, p_start + p_length - 1,
          v_h.kind, v_h.cue, v_h.replacement, v_h.target, v_h.unit, v_h.times)
  returning id into v_id;
  perform private.join_challenge_as(v_id, v_me, v_today);
  return v_id;
end $$;
revoke all on function public.start_challenge_with(uuid, text, jsonb, integer, date, date) from public, anon;
grant execute on function public.start_challenge_with(uuid, text, jsonb, integer, date, date) to authenticated;

-- Editing with the full set of habit options. Before the start everything can change and everyone who joined
-- gets the change. Once it is running, only the challenge's name and the habit's name can change.
create or replace function public.update_challenge_with(p_challenge uuid, p_name text, p_habit jsonb, p_length integer, p_start date, p_today date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_today date := private.clamp_today(p_today);
  v_ch public.challenges%rowtype;
  v_name text := btrim(coalesce(p_name, ''));
  v_title text := btrim(coalesce(p_habit ->> 'title', ''));
  v_h record;
begin
  select * into v_ch from public.challenges c where c.id = p_challenge and c.deleted_at is null;
  if v_ch.id is null or v_me is null or v_ch.created_by is distinct from v_me then
    raise exception 'Only the person who started this challenge can change it.';
  end if;
  if v_today > v_ch.end_day then raise exception 'This challenge has already finished.'; end if;
  if v_name = '' or v_title = '' or char_length(v_title) > 120 then raise exception 'Give the challenge a name and a habit.'; end if;

  if v_today < v_ch.start_day then
    select * into v_h from private.read_challenge_habit(p_habit);
    if p_start is null or p_start < v_today or p_start > v_today + 60 then
      raise exception 'Pick a start day from today up to 60 days ahead.';
    end if;
    if p_length is null or p_length < 3 or p_length > 731 then
      raise exception 'A challenge lasts from 3 days up to two years.';
    end if;
    update public.challenges c
       set name = v_name, habit_title = v_h.title, days = v_h.days, length_days = p_length,
           start_day = p_start, end_day = p_start + p_length - 1,
           kind = v_h.kind, cue = v_h.cue, replacement = v_h.replacement,
           target_count = v_h.target, unit = v_h.unit, times_per_week = v_h.times
     where c.id = p_challenge;
    -- Everyone who joined gets the new plan on their own habit. A name they changed for themselves is kept.
    update public.habits h
       set days = v_h.days, start_date = p_start,
           title = case when h.title = v_ch.habit_title then v_h.title else h.title end,
           kind = v_h.kind, cue = v_h.cue, replacement = v_h.replacement,
           target_count = v_h.target, unit = v_h.unit, times_per_week = v_h.times
      from public.challenge_members cm
     where cm.challenge_id = p_challenge and cm.left_at is null and cm.habit_id = h.id;
  else
    update public.challenges c set name = v_name, habit_title = v_title where c.id = p_challenge;
    update public.habits h
       set title = v_title
      from public.challenge_members cm
     where cm.challenge_id = p_challenge and cm.left_at is null and cm.habit_id = h.id and h.title = v_ch.habit_title;
  end if;
end $$;
revoke all on function public.update_challenge_with(uuid, text, jsonb, integer, date, date) from public, anon;
grant execute on function public.update_challenge_with(uuid, text, jsonb, integer, date, date) to authenticated;

-- The board now carries the habit's settings, and counts "times a week" challenges by the week:
-- the total is the number of times asked for over the whole challenge, and a week never counts for more than its target.
create or replace function public.challenge_board(p_today date)
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id, private.clamp_today(p_today) as today),
  mine as (
    select c.*, me.today, me.id as me_id,
           case when c.times_per_week is null
                then (select count(*) from generate_series(c.start_day::timestamp, c.end_day::timestamp, interval '1 day') d(day)
                       where extract(dow from d.day)::smallint = any (c.days))::int
                else greatest(1, round(c.length_days * c.times_per_week / 7.0))::int end as total,
           (select to_jsonb(x) from (select cm.habit_id, cm.left_at is not null as has_left, cm.closed_at is not null as closed
                                       from public.challenge_members cm where cm.challenge_id = c.id and cm.user_id = me.id) x) as my_row
    from public.challenges c
    cross join me
    where exists (select 1 from public.group_members m where m.group_id = c.group_id and m.user_id = me.id)
      and c.deleted_at is null
      and (c.end_day >= me.today - 14
           or exists (select 1 from public.challenge_members cm
                       where cm.challenge_id = c.id and cm.user_id = me.id and cm.closed_at is null and cm.left_at is null
                         and c.end_day >= me.today - 60))
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'group_id', c.group_id, 'name', c.name, 'habit_title', c.habit_title, 'days', c.days,
    'kind', c.kind, 'cue', c.cue, 'replacement', c.replacement, 'target_count', c.target_count, 'unit', c.unit,
    'times_per_week', c.times_per_week,
    'length_days', c.length_days, 'start_day', c.start_day, 'end_day', c.end_day, 'created_by', c.created_by,
    'status', case when c.today < c.start_day then 'upcoming' when c.today > c.end_day then 'ended' else 'running' end,
    'day_number', greatest(0, least(c.today, c.end_day) - c.start_day + 1),
    'total_days', c.total,
    'joinable', c.my_row is null and c.today <= c.start_day + 2,
    'me', c.my_row,
    'members', (
      select coalesce(jsonb_agg(
        case when c.my_row is null or (c.my_row ->> 'has_left')::boolean then jsonb_build_object('user_id', cm.user_id)
        else jsonb_build_object(
          'user_id', cm.user_id,
          'days_done', case when c.times_per_week is null
            then (select count(*) from public.checkins k
                   where k.habit_id = cm.habit_id and k.status = 'done'
                     and k.day between c.start_day and least(c.today, c.end_day)
                     and extract(dow from k.day)::smallint = any (c.days))
            else least(c.total, (select coalesce(sum(least(w.n, c.times_per_week)), 0) from (
                   select count(*) as n from public.checkins k
                    where k.habit_id = cm.habit_id and k.status = 'done'
                      and k.day between c.start_day and least(c.today, c.end_day)
                    group by date_trunc('week', k.day::timestamp)) w)) end,
          'today_done', exists (select 1 from public.checkins k where k.habit_id = cm.habit_id and k.status = 'done' and k.day = c.today)
            or (c.times_per_week is not null and (select count(*) from public.checkins k
                   where k.habit_id = cm.habit_id and k.status = 'done'
                     and k.day between greatest(c.start_day, date_trunc('week', c.today::timestamp)::date) and c.today) >= c.times_per_week),
          'last7', (
            select coalesce(jsonb_agg(z.state order by z.day), '[]'::jsonb) from (
              select d.day::date as day,
                     case when exists (select 1 from public.checkins k where k.habit_id = cm.habit_id and k.status = 'done' and k.day = d.day::date) then 'd'
                          when d.day::date = c.today then 't'
                          when c.times_per_week is not null then 'r' else 'm' end as state
              from generate_series(c.start_day::timestamp, least(c.today, c.end_day)::timestamp, interval '1 day') d(day)
              where extract(dow from d.day)::smallint = any (c.days)
              order by d.day desc limit 7
            ) z)
        ) end order by cm.joined_at), '[]'::jsonb)
      from public.challenge_members cm
      where cm.challenge_id = c.id and cm.left_at is null
    )
  ) order by c.start_day, c.created_at), '[]'::jsonb)
  from mine c;
$$;
