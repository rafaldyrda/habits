-- Editing and deleting challenges.

-- A deleted challenge is kept but hidden, so nothing is lost by accident.
alter table public.challenges add column deleted_at timestamptz;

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
      and c.deleted_at is null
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
  if (select count(*) from public.challenges c where c.group_id = p_group and c.end_day >= v_today and c.deleted_at is null) >= 10 then
    raise exception 'This group already has 10 challenges on the go.';
  end if;
  insert into public.challenges (group_id, created_by, name, habit_title, days, length_days, start_day, end_day)
  values (p_group, v_me, v_name, v_habit, p_days, p_length, p_start, p_start + p_length - 1)
  returning id into v_id;
  perform private.join_challenge_as(v_id, v_me, v_today);
  return v_id;
end $$;

create or replace function public.join_challenge(p_challenge uuid, p_today date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_today date := private.clamp_today(p_today);
  v_ch public.challenges%rowtype;
begin
  if v_me is null then raise exception 'You need to sign in first.'; end if;
  select * into v_ch from public.challenges c where c.id = p_challenge;
  if v_ch.id is null or v_ch.deleted_at is not null or not exists (select 1 from public.group_members m where m.group_id = v_ch.group_id and m.user_id = v_me) then
    raise exception 'That challenge was not found.';
  end if;
  if exists (select 1 from public.challenge_members cm where cm.challenge_id = p_challenge and cm.user_id = v_me) then
    raise exception 'You already joined this challenge.';
  end if;
  if v_today > v_ch.start_day + 2 then raise exception 'This challenge is too far along to join.'; end if;
  perform private.join_challenge_as(p_challenge, v_me, v_today);
end $$;

-- The person who started a challenge can change it. Once it is running, only its name and habit can change.
create or replace function public.update_challenge(p_challenge uuid, p_name text, p_habit text, p_days smallint[], p_length integer, p_start date, p_today date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_today date := private.clamp_today(p_today);
  v_ch public.challenges%rowtype;
  v_name text := btrim(coalesce(p_name, ''));
  v_habit text := btrim(coalesce(p_habit, ''));
begin
  select * into v_ch from public.challenges c where c.id = p_challenge and c.deleted_at is null;
  if v_ch.id is null or v_me is null or v_ch.created_by is distinct from v_me then
    raise exception 'Only the person who started this challenge can change it.';
  end if;
  if v_today > v_ch.end_day then raise exception 'This challenge has already finished.'; end if;
  if v_name = '' or v_habit = '' then raise exception 'Give the challenge a name and a habit.'; end if;

  if v_today < v_ch.start_day then
    if p_start is null or p_start < v_today or p_start > v_today + 60 then
      raise exception 'Pick a start day from today up to 60 days ahead.';
    end if;
    update public.challenges c
       set name = v_name, habit_title = v_habit, days = p_days, length_days = p_length,
           start_day = p_start, end_day = p_start + p_length - 1
     where c.id = p_challenge;
    -- Everyone who joined gets the new plan on their own habit.
    update public.habits h
       set days = p_days, start_date = p_start,
           title = case when h.title = v_ch.habit_title then v_habit else h.title end
      from public.challenge_members cm
     where cm.challenge_id = p_challenge and cm.left_at is null and cm.habit_id = h.id;
  else
    update public.challenges c set name = v_name, habit_title = v_habit where c.id = p_challenge;
    -- A habit someone renamed for themselves keeps their own name.
    update public.habits h
       set title = v_habit
      from public.challenge_members cm
     where cm.challenge_id = p_challenge and cm.left_at is null and cm.habit_id = h.id and h.title = v_ch.habit_title;
  end if;
end $$;
revoke all on function public.update_challenge(uuid, text, text, smallint[], integer, date, date) from public, anon;
grant execute on function public.update_challenge(uuid, text, text, smallint[], integer, date, date) to authenticated;

-- The person who started a challenge, or the group's owner, can delete it for everyone.
-- Before the start, the habit it added is archived. Once it is running, people keep the habit as their own.
create or replace function public.delete_challenge(p_challenge uuid, p_today date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_today date := private.clamp_today(p_today);
  v_ch public.challenges%rowtype;
begin
  select * into v_ch from public.challenges c where c.id = p_challenge and c.deleted_at is null;
  if v_ch.id is null or v_me is null
     or not (v_ch.created_by is not distinct from v_me
             or exists (select 1 from public.groups g where g.id = v_ch.group_id and g.owner_id = v_me)) then
    raise exception 'Only the person who started this challenge or the group owner can delete it.';
  end if;
  if v_today < v_ch.start_day then
    update public.habits h set archived_at = now()
      from public.challenge_members cm
     where cm.challenge_id = p_challenge and cm.left_at is null and cm.habit_id = h.id and h.archived_at is null;
  end if;
  update public.challenges c set deleted_at = now() where c.id = p_challenge;
end $$;
revoke all on function public.delete_challenge(uuid, date) from public, anon;
grant execute on function public.delete_challenge(uuid, date) to authenticated;
