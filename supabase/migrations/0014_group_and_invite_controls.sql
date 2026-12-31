-- Controls for invites and groups, and tighter column access.

-- Longer codes for new accounts and groups. Existing codes keep working.
create or replace function private.new_invite_code()
returns text
language plpgsql set search_path = ''
as $$
declare
  code text;
begin
  loop
    code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
    exit when not exists (select 1 from public.profiles p where p.invite_code = code);
  end loop;
  return code;
end;
$$;
revoke all on function private.new_invite_code() from public, anon, authenticated;

alter table public.groups alter column invite_code set default substr(replace(gen_random_uuid()::text, '-', ''), 1, 20);

-- Every sign-up now needs a valid invite code. The "first account" exception is gone.
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  code text := upper(trim(coalesce(new.raw_user_meta_data ->> 'invite_code', '')));
  inviter uuid;
begin
  select p.id into inviter from public.profiles p where p.invite_code = code;
  if inviter is null then
    raise exception 'A valid invite code is needed to create an account.';
  end if;
  insert into public.profiles (id, display_name, invited_by)
  values (
    new.id,
    coalesce(
      nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 60), ''),
      nullif(left(split_part(coalesce(new.email, ''), '@', 1), 60), ''),
      'Member'
    ),
    inviter
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- A group's owner can take a member out of the group.
create policy "group_members_owner_remove" on public.group_members for delete to authenticated
  using (exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));

-- Through the API a group can only be named. Its code changes only through new_group_invite().
revoke insert, update on public.groups from authenticated;
grant insert (name), update (name) on public.groups to authenticated;

create or replace function public.new_group_invite(p_group uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  fresh text;
begin
  update public.groups g
  set invite_code = substr(replace(gen_random_uuid()::text, '-', ''), 1, 20)
  where g.id = p_group and g.owner_id = (select auth.uid())
  returning g.invite_code into fresh;
  if fresh is null then
    raise exception 'Only the person who started this group can change its invite link.';
  end if;
  return fresh;
end;
$$;
revoke all on function public.new_group_invite(uuid) from public, anon;
grant execute on function public.new_group_invite(uuid) to authenticated;

-- A person's own invite code: read it, or swap it for a new one if it leaked.
create or replace function public.my_invite_code()
returns text
language sql stable security definer set search_path = ''
as $$
  select p.invite_code from public.profiles p where p.id = (select auth.uid());
$$;
revoke all on function public.my_invite_code() from public, anon;
grant execute on function public.my_invite_code() to authenticated;

create or replace function public.new_my_invite_code()
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  fresh text;
begin
  update public.profiles p set invite_code = private.new_invite_code()
  where p.id = (select auth.uid())
  returning p.invite_code into fresh;
  if fresh is null then
    raise exception 'You need to sign in first.';
  end if;
  return fresh;
end;
$$;
revoke all on function public.new_my_invite_code() from public, anon;
grant execute on function public.new_my_invite_code() to authenticated;

-- Group mates can read a nickname, a photo and whether progress is shared. Nothing else on a profile.
revoke select on public.profiles from authenticated, anon;
grant select (id, display_name, avatar_path, share_progress) on public.profiles to authenticated;
