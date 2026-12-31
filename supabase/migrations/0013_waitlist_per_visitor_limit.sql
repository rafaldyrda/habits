-- The waiting list brake was global, so one person could block everyone.
-- Now each visitor is limited on their own, with a much higher overall ceiling as a backstop.

create table private.waitlist_hits (
  visitor text not null,
  at timestamptz not null default now()
);
create index waitlist_hits_visitor_at_idx on private.waitlist_hits (visitor, at);
alter table private.waitlist_hits enable row level security;
revoke all on private.waitlist_hits from anon, authenticated;

create or replace function public.join_waitlist(p_first_name text, p_email text, p_source text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  clean_name text := left(trim(coalesce(p_first_name, '')), 60);
  clean_email text := lower(trim(coalesce(p_email, '')));
  headers json := nullif(current_setting('request.headers', true), '')::json;
  address text;
  v_visitor text;
begin
  if clean_name = '' then
    raise exception 'Please enter your first name.';
  end if;
  if char_length(clean_email) not between 5 and 254 or clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.';
  end if;

  -- Who is calling: the address set by the network edge, which the caller cannot choose.
  address := coalesce(
    nullif(trim(headers->>'cf-connecting-ip'), ''),
    nullif(trim(regexp_replace(coalesce(headers->>'x-forwarded-for', ''), '^.*,', '')), ''),
    'unknown');
  v_visitor := md5('habit-journal:' || address);  -- stored hashed, never the address itself

  delete from private.waitlist_hits h where h.at < now() - interval '1 day';
  if (select count(*) from private.waitlist_hits h where h.visitor = v_visitor and h.at > now() - interval '1 hour') >= 5 then
    raise exception 'The list is busy right now. Please try again in a few minutes.';
  end if;
  if (select count(*) from private.waitlist_hits h where h.at > now() - interval '1 hour') >= 300 then
    raise exception 'The list is busy right now. Please try again in a few minutes.';
  end if;
  insert into private.waitlist_hits (visitor) values (v_visitor);

  insert into public.waitlist (first_name, email, source)
  values (clean_name, clean_email, left(p_source, 60))
  on conflict (lower(email)) do nothing;
end;
$$;

revoke all on function public.join_waitlist(text, text, text) from public;
grant execute on function public.join_waitlist(text, text, text) to anon, authenticated;
