-- Group challenges: one shared habit that a group does together for a fixed number of days.

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 60),
  habit_title text not null check (char_length(habit_title) between 1 and 120),
  days smallint[] not null check (days <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(days) >= 1),
  length_days integer not null check (length_days in (7, 14, 21, 30, 66)),
  start_day date not null,
  end_day date not null,
  created_at timestamptz not null default now(),
  notified_at timestamptz
);
create index challenges_group on public.challenges (group_id, end_day);

-- One row per person who joined. habit_id is that person's own habit for the challenge.
create table public.challenge_members (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  habit_id uuid references public.habits (id) on delete set null,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  closed_at timestamptz,
  primary key (challenge_id, user_id)
);
create index challenge_members_user on public.challenge_members (user_id);

-- Everything goes through the functions below, so the tables themselves are closed.
alter table public.challenges enable row level security;
alter table public.challenge_members enable row level security;
revoke all on public.challenges from anon, authenticated;
revoke all on public.challenge_members from anon, authenticated;
grant all on public.challenges to service_role;
grant all on public.challenge_members to service_role;

create or replace function private.clamp_today(p_today date) returns date
language sql stable set search_path = '' as $$
  select case when p_today is not null and abs(p_today - current_date) <= 1 then p_today else current_date end;
$$;

-- Adds the challenge habit to the signed-in person's own habits and records that they joined.
create or replace function private.join_challenge_as(p_challenge uuid, p_user uuid, p_today date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ch public.challenges%rowtype;
  v_habit uuid;
begin
  select * into v_ch from public.challenges c where c.id = p_challenge;
  insert into public.habits (user_id, title, days, start_date, kind)
  values (p_user, v_ch.habit_title, v_ch.days, greatest(v_ch.start_day, p_today), 'build')
  returning id into v_habit;
  insert into public.challenge_members (challenge_id, user_id, habit_id)
  values (p_challenge, p_user, v_habit);
end $$;
revoke all on function private.join_challenge_as(uuid, uuid, date) from public, anon, authenticated;

-- Anyone in a group can start a challenge. The person who starts it joins it.
create or replace function public.start_challenge(p_group uuid, p_name text, p_habit text, p_days smallint[], p_length integer, p_start date, p_today date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_today date := private.clamp_today(p_today);
  v_name text := btrim(coalesce(p_name, ''));
  v_habit text := btrim(coalesce(p_habit, ''));
  v_id uuid;
begin
  if v_me is null then raise exception 'You need to sign in first.'; end if;
  if not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = v_me) then
    raise exception 'You are not in that group.';
  end if;
  if v_name = '' or v_habit = '' then raise exception 'Give the challenge a name and a habit.'; end if;
  if p_start is null or p_start < v_today or p_start > v_today + 60 then
    raise exception 'Pick a start day from today up to 60 days ahead.';
  end if;
  if (select count(*) from public.challenges c where c.group_id = p_group and c.end_day >= v_today) >= 10 then
    raise exception 'This group already has 10 challenges on the go.';
  end if;
  insert into public.challenges (group_id, created_by, name, habit_title, days, length_days, start_day, end_day)
  values (p_group, v_me, v_name, v_habit, p_days, p_length, p_start, p_start + p_length - 1)
  returning id into v_id;
  perform private.join_challenge_as(v_id, v_me, v_today);
  return v_id;
end $$;
revoke all on function public.start_challenge(uuid, text, text, smallint[], integer, date, date) from public, anon;
grant execute on function public.start_challenge(uuid, text, text, smallint[], integer, date, date) to authenticated;

-- Group members can join until the end of the challenge's third day.
create or replace function public.join_challenge(p_challenge uuid, p_today date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_today date := private.clamp_today(p_today);
  v_ch public.challenges%rowtype;
begin
  if v_me is null then raise exception 'You need to sign in first.'; end if;
  select * into v_ch from public.challenges c where c.id = p_challenge;
  if v_ch.id is null or not exists (select 1 from public.group_members m where m.group_id = v_ch.group_id and m.user_id = v_me) then
    raise exception 'That challenge was not found.';
  end if;
  if exists (select 1 from public.challenge_members cm where cm.challenge_id = p_challenge and cm.user_id = v_me) then
    raise exception 'You already joined this challenge.';
  end if;
  if v_today > v_ch.start_day + 2 then raise exception 'This challenge is too far along to join.'; end if;
  perform private.join_challenge_as(p_challenge, v_me, v_today);
end $$;
revoke all on function public.join_challenge(uuid, date) from public, anon;
grant execute on function public.join_challenge(uuid, date) to authenticated;

-- Leaving keeps the habit as an ordinary, private habit.
create or replace function public.leave_challenge(p_challenge uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.challenge_members cm set left_at = now()
  where cm.challenge_id = p_challenge and cm.user_id = (select auth.uid()) and cm.left_at is null;
end $$;
revoke all on function public.leave_challenge(uuid) from public, anon;
grant execute on function public.leave_challenge(uuid) to authenticated;

-- After the finish, each person puts the result card away.
create or replace function public.close_challenge(p_challenge uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.challenge_members cm set closed_at = now()
  where cm.challenge_id = p_challenge and cm.user_id = (select auth.uid()) and cm.closed_at is null;
end $$;
revoke all on function public.close_challenge(uuid) from public, anon;
grant execute on function public.close_challenge(uuid) to authenticated;

-- The challenges of the signed-in person's groups. Everyone in the group sees that a challenge
-- exists and who is in. Only people who joined see each other's days.
create or replace function public.challenge_board(p_today date)
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id, private.clamp_today(p_today) as today),
  mine as (
    select c.*, me.today, me.id as me_id,
           (select to_jsonb(x) from (select cm.habit_id, cm.left_at is not null as has_left, cm.closed_at is not null as closed
                                       from public.challenge_members cm where cm.challenge_id = c.id and cm.user_id = me.id) x) as my_row
    from public.challenges c
    cross join me
    where exists (select 1 from public.group_members m where m.group_id = c.group_id and m.user_id = me.id)
      and (c.end_day >= me.today - 14
           or exists (select 1 from public.challenge_members cm
                       where cm.challenge_id = c.id and cm.user_id = me.id and cm.closed_at is null and cm.left_at is null
                         and c.end_day >= me.today - 60))
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'group_id', c.group_id, 'name', c.name, 'habit_title', c.habit_title, 'days', c.days,
    'length_days', c.length_days, 'start_day', c.start_day, 'end_day', c.end_day, 'created_by', c.created_by,
    'status', case when c.today < c.start_day then 'upcoming' when c.today > c.end_day then 'ended' else 'running' end,
    'day_number', greatest(0, least(c.today, c.end_day) - c.start_day + 1),
    'total_days', (select count(*) from generate_series(c.start_day::timestamp, c.end_day::timestamp, interval '1 day') d(day)
                    where extract(dow from d.day)::smallint = any (c.days)),
    'joinable', c.my_row is null and c.today <= c.start_day + 2,
    'me', c.my_row,
    'members', (
      select coalesce(jsonb_agg(
        case when c.my_row is null or (c.my_row ->> 'has_left')::boolean then jsonb_build_object('user_id', cm.user_id)
        else jsonb_build_object(
          'user_id', cm.user_id,
          'days_done', (select count(*) from public.checkins k
                         where k.habit_id = cm.habit_id and k.status = 'done'
                           and k.day between c.start_day and least(c.today, c.end_day)
                           and extract(dow from k.day)::smallint = any (c.days)),
          'today_done', exists (select 1 from public.checkins k where k.habit_id = cm.habit_id and k.status = 'done' and k.day = c.today),
          'last7', (
            select coalesce(jsonb_agg(z.state order by z.day), '[]'::jsonb) from (
              select d.day::date as day,
                     case when exists (select 1 from public.checkins k where k.habit_id = cm.habit_id and k.status = 'done' and k.day = d.day::date) then 'd'
                          when d.day::date = c.today then 't' else 'm' end as state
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
revoke all on function public.challenge_board(date) from public, anon;
grant execute on function public.challenge_board(date) to authenticated;
