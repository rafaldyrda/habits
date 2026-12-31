-- Feature 4: weekly reviews. One private entry per person per week.
create table public.reviews (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  worked text check (char_length(worked) <= 1000),
  blocked text check (char_length(blocked) <= 1000),
  next_change text check (char_length(next_change) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_start)
);

alter table public.reviews enable row level security;

create policy "reviews_owner_all" on public.reviews for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.reviews from anon;
grant select, insert, update, delete on public.reviews to authenticated;
