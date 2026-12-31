-- Waiting list for the public landing page.
-- Nobody can read or write the table through the API. Visitors add themselves through
-- join_waitlist(), which never reveals whether an email was already on the list.

create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (char_length(first_name) between 1 and 60),
  email text not null check (char_length(email) between 5 and 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  source text check (char_length(source) <= 60),
  created_at timestamptz not null default now()
);
create unique index waitlist_email_key on public.waitlist (lower(email));
create index waitlist_created_at_idx on public.waitlist (created_at);

alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon, authenticated;

create or replace function public.join_waitlist(p_first_name text, p_email text, p_source text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  clean_name text := left(trim(coalesce(p_first_name, '')), 60);
  clean_email text := lower(trim(coalesce(p_email, '')));
begin
  if clean_name = '' then
    raise exception 'Please enter your first name.';
  end if;
  if char_length(clean_email) not between 5 and 254 or clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.';
  end if;
  -- A simple brake against someone flooding the list.
  if (select count(*) from public.waitlist w where w.created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'The list is busy right now. Please try again in a few minutes.';
  end if;
  insert into public.waitlist (first_name, email, source)
  values (clean_name, clean_email, left(p_source, 60))
  on conflict (lower(email)) do nothing;
end;
$$;

revoke all on function public.join_waitlist(text, text, text) from public;
grant execute on function public.join_waitlist(text, text, text) to anon, authenticated;
