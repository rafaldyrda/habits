-- People can put their habits in their own order. Habits without a place keep the old order (oldest first) after the placed ones.
alter table public.habits add column if not exists sort_order integer;

-- Saves the whole order in one go. Runs as the caller, so the habits rules still apply:
-- a person can only place their own habits.
create or replace function public.set_habit_order(habit_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $function$
  update public.habits as h
     set sort_order = o.place
    from unnest(habit_ids) with ordinality as o(id, place)
   where h.id = o.id
     and h.user_id = (select auth.uid())
     and cardinality(habit_ids) <= 500;
$function$;

revoke all on function public.set_habit_order(uuid[]) from public, anon;
grant execute on function public.set_habit_order(uuid[]) to authenticated;
