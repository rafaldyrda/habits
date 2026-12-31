-- Habit journal: tables, privacy rules and helper functions.
-- Everything is private to its owner unless a habit is marked "shared",
-- in which case people in the same group can see the habit and its check-ins.
-- Goals and daily notes are never visible to anyone else.

create schema if not exists private;

-- ---------- Tables ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  category text check (char_length(category) <= 30),
  target_value numeric check (target_value > 0),
  current_value numeric not null default 0 check (current_value >= 0),
  unit text check (char_length(unit) <= 20),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid references public.goals (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  cue text check (char_length(cue) <= 120),
  -- Days of the week the habit is scheduled: 0 = Sunday ... 6 = Saturday.
  days smallint[] not null default '{0,1,2,3,4,5,6}'
    check (days <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(days) >= 1),
  shared boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.checkins (
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (habit_id, day)
);

create table public.notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  body text not null check (char_length(body) <= 500),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index goals_user_id_idx on public.goals (user_id);
create index habits_user_id_idx on public.habits (user_id);
create index habits_goal_id_idx on public.habits (goal_id);
create index checkins_user_day_idx on public.checkins (user_id, day);
create index groups_owner_id_idx on public.groups (owner_id);
create index group_members_user_id_idx on public.group_members (user_id);

-- ---------- Helper functions (private schema, not reachable through the API) ----------

create function private.is_group_member(gid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.group_members gm
    where gm.group_id = gid and gm.user_id = (select auth.uid())
  );
$$;

create function private.shares_group_with(other uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members a
    join public.group_members b on a.group_id = b.group_id
    where a.user_id = (select auth.uid()) and b.user_id = other
  );
$$;

create function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 60), ''),
      nullif(left(split_part(coalesce(new.email, ''), '@', 1), 60), ''),
      'Member'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.handle_new_group()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.group_members (group_id, user_id)
  values (new.id, new.owner_id)
  on conflict do nothing;
  return new;
end;
$$;

create trigger on_group_created
  after insert on public.groups
  for each row execute function private.handle_new_group();

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.is_group_member(uuid) to authenticated;
grant execute on function private.shares_group_with(uuid) to authenticated;

-- Joining a group is done with an invite code, so the code never has to be
-- readable by people who are not yet members.
create function public.join_group(code text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  gid uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'You need to sign in first.';
  end if;
  select g.id into gid from public.groups g where g.invite_code = lower(trim(code));
  if gid is null then
    raise exception 'That invite code was not found.';
  end if;
  insert into public.group_members (group_id, user_id)
  values (gid, (select auth.uid()))
  on conflict do nothing;
  return gid;
end;
$$;

revoke all on function public.join_group(text) from public, anon;
grant execute on function public.join_group(text) to authenticated;

-- ---------- Row-level security ----------

alter table public.profiles enable row level security;
alter table public.goals enable row level security;
alter table public.habits enable row level security;
alter table public.checkins enable row level security;
alter table public.notes enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;

-- Profiles: you see your own name and the names of people in your groups.
create policy "profiles_select" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_group_with(id));
create policy "profiles_insert_own" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Goals: owner only, always.
create policy "goals_owner_all" on public.goals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Habits: owner has full control; group members can read habits marked shared.
create policy "habits_select" on public.habits for select to authenticated
  using (
    user_id = (select auth.uid())
    or (shared and archived_at is null and private.shares_group_with(user_id))
  );
create policy "habits_insert_own" on public.habits for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (goal_id is null or goal_id in (select g.id from public.goals g where g.user_id = (select auth.uid())))
  );
create policy "habits_update_own" on public.habits for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (goal_id is null or goal_id in (select g.id from public.goals g where g.user_id = (select auth.uid())))
  );
create policy "habits_delete_own" on public.habits for delete to authenticated
  using (user_id = (select auth.uid()));

-- Check-ins: owner has full control; group members can read check-ins of shared habits.
create policy "checkins_select" on public.checkins for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.habits h
      where h.id = habit_id
        and h.shared and h.archived_at is null
        and private.shares_group_with(h.user_id)
    )
  );
create policy "checkins_insert_own" on public.checkins for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid()))
  );
create policy "checkins_delete_own" on public.checkins for delete to authenticated
  using (user_id = (select auth.uid()));

-- Notes: owner only, always.
create policy "notes_owner_all" on public.notes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Groups: visible to members; managed by the owner.
create policy "groups_select" on public.groups for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_group_member(id));
create policy "groups_insert_own" on public.groups for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "groups_update_owner" on public.groups for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "groups_delete_owner" on public.groups for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Memberships: visible to fellow members; you can leave a group yourself.
-- Joining happens only through join_group() or by creating a group.
create policy "group_members_select" on public.group_members for select to authenticated
  using (private.is_group_member(group_id));
create policy "group_members_leave" on public.group_members for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- API access ----------

revoke all on public.profiles, public.goals, public.habits, public.checkins,
  public.notes, public.groups, public.group_members from anon;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.goals to authenticated;
grant select, insert, update, delete on public.habits to authenticated;
grant select, insert, delete on public.checkins to authenticated;
grant select, insert, update, delete on public.notes to authenticated;
grant select, insert, update, delete on public.groups to authenticated;
grant select, delete on public.group_members to authenticated;
