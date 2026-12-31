-- Before joining a group from an invite link, the app asks the person first.
-- This returns just enough to ask the question: the group's name and the name of
-- the person who invited them (or the group's owner). Only someone who already
-- holds the group's invite code can call it, and that code already lets them join.

create or replace function public.group_offer(code text)
returns table (group_id uuid, group_name text, inviter_name text, already_member boolean)
language plpgsql stable security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  g record;
  inviter uuid;
  host uuid;
begin
  if me is null then
    raise exception 'You need to sign in first.';
  end if;
  select gr.id, gr.name, gr.owner_id into g
  from public.groups gr where gr.invite_code = lower(trim(code));
  if g.id is null then
    return;
  end if;
  select p.invited_by into inviter from public.profiles p where p.id = me;
  if inviter is not null and exists (
    select 1 from public.group_members m where m.group_id = g.id and m.user_id = inviter
  ) then
    host := inviter;
  else
    host := g.owner_id;
  end if;
  return query
  select g.id, g.name,
    (select p.display_name from public.profiles p where p.id = host),
    exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = me);
end;
$$;

revoke all on function public.group_offer(text) from public, anon;
grant execute on function public.group_offer(text) to authenticated;
