-- Invite-only sign-up with referral tracking.
-- Every person has their own invite code. A new account can only be created
-- with a valid code, and the account records whose code was used.

-- An unambiguous 10-character code, checked for uniqueness.
create function private.new_invite_code()
returns text
language plpgsql set search_path = ''
as $$
declare
  code text;
begin
  loop
    code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    exit when not exists (select 1 from public.profiles p where p.invite_code = code);
  end loop;
  return code;
end;
$$;

alter table public.profiles
  add column invite_code text,
  add column invited_by uuid references auth.users (id) on delete set null;

update public.profiles set invite_code = private.new_invite_code() where invite_code is null;

alter table public.profiles
  alter column invite_code set not null,
  alter column invite_code set default private.new_invite_code(),
  add constraint profiles_invite_code_key unique (invite_code);

create index profiles_invited_by_idx on public.profiles (invited_by);

-- Creating an account now requires a valid invite code, passed in the sign-up
-- details. This runs inside the database, so it cannot be skipped by calling
-- the sign-up service directly. The very first account needs no code.
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  code text := upper(trim(coalesce(new.raw_user_meta_data ->> 'invite_code', '')));
  inviter uuid;
begin
  select p.id into inviter from public.profiles p where p.invite_code = code;
  if inviter is null and exists (select 1 from public.profiles) then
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

-- People may change only their nickname, sharing switch and photo. Their invite
-- code and who invited them are fixed, and profiles are created by the trigger above.
revoke insert, update on public.profiles from authenticated;
grant update (display_name, share_progress, avatar_path) on public.profiles to authenticated;

-- Lets the sign-up form say straight away whether a code is valid.
create function public.check_invite(code text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.invite_code = upper(trim(code)));
$$;

revoke all on function public.check_invite(text) from public;
grant execute on function public.check_invite(text) to anon, authenticated;

-- The people who joined with the caller's invite code: nickname and join date only.
create function public.my_referrals()
returns table (display_name text, joined_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p.display_name, p.created_at
  from public.profiles p
  where p.invited_by = (select auth.uid())
  order by p.created_at;
$$;

revoke all on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated;
