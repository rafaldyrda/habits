-- Feature 5: shared group streak.
-- A group's streak grows on every day that all of its sharing members keep
-- their day (at least 60% of that day's habits done). Like the percentages,
-- the function returns numbers only: never habits, goals or notes.

-- The day a person started sharing, so earlier days do not count for or against a group.
alter table public.profiles add column share_since date;
update public.profiles set share_since = current_date where share_progress;

create function private.track_share_since()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not new.share_progress then
    new.share_since := null;
  elsif tg_op = 'INSERT' or not old.share_progress then
    new.share_since := current_date;
  else
    new.share_since := old.share_since; -- cannot be backdated
  end if;
  return new;
end;
$$;

create trigger profiles_share_since
  before insert or update on public.profiles
  for each row execute function private.track_share_since();

create function public.group_streaks(today date)
returns table (group_id uuid, current_streak integer, best_streak integer, kept_today integer, sharing_today integer)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  t date := case when abs(today - current_date) <= 1 then today else current_date end;
  from_day date := t - 119; -- streaks are counted over the last 120 days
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
        -- Sharing members, each counted from the later of joining and starting to share.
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
        -- Fixed-day habits: every planned, unskipped day ...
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
        -- ... plus any day a habit of either shape was done.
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
        run := 0; -- a streak needs at least two sharing members
      elsif d.with_plans = 0 then
        null; -- nobody had anything planned: the day neither counts nor breaks
      elsif d.kept = d.with_plans then
        run := run + 1;
        best := greatest(best, run);
      elsif d.day < t then
        run := 0; -- today is not judged until it is over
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
$$;

revoke all on function public.group_streaks(date) from public, anon;
grant execute on function public.group_streaks(date) to authenticated;
revoke all on function private.track_share_since() from public;
