-- Sharing starts on the person's own calendar day, not the server's (UTC) day.
create or replace function private.track_share_since()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  local_day date := nullif(current_setting('app.local_today', true), '')::date;
begin
  if not new.share_progress then
    new.share_since := null;
  elsif tg_op = 'INSERT' or not old.share_progress then
    new.share_since := coalesce(local_day, current_date);
  else
    new.share_since := old.share_since;
  end if;
  return new;
end;
$$;

create or replace function public.set_sharing(p_share boolean, p_today date default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'You need to sign in first.';
  end if;
  -- The caller's date is trusted only within a day of the server's, which covers every time zone.
  perform set_config('app.local_today',
    case when p_today is not null and abs(p_today - current_date) <= 1 then p_today::text else '' end, true);
  update public.profiles p set share_progress = coalesce(p_share, false) where p.id = me;
end;
$$;
revoke all on function public.set_sharing(boolean, date) from public, anon;
grant execute on function public.set_sharing(boolean, date) to authenticated;

-- The group streak now looks back 400 days instead of 120, so a long streak is not cut short.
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

-- Remove permissions nothing uses, so a future mistake cannot switch them on.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke all on public.goals, public.habits, public.checkins, public.notes, public.reviews, public.groups, public.group_members, public.profiles from anon;
revoke delete on public.profiles from authenticated;
revoke insert, update on public.group_members from authenticated;
drop policy if exists "profiles_insert_own" on public.profiles;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;
