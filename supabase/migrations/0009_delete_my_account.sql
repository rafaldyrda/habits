-- Lets a signed-in person permanently delete their own account.
-- Everything they own goes with it: profile, goals, habits, check-ins, notes,
-- reviews and group memberships. A group they own is handed to its
-- longest-standing other member; a group with no other members is deleted.
create function public.delete_my_account()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  g record;
  heir uuid;
begin
  if me is null then
    raise exception 'You need to sign in first.';
  end if;
  for g in select gr.id from public.groups gr where gr.owner_id = me loop
    select gm.user_id into heir
    from public.group_members gm
    where gm.group_id = g.id and gm.user_id <> me
    order by gm.joined_at
    limit 1;
    if heir is not null then
      update public.groups set owner_id = heir where id = g.id;
    end if;
  end loop;
  delete from auth.users where id = me;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
