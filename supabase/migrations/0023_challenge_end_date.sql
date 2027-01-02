-- A challenge can now end on a date the starter picks, so its length is any number of days from 3 to 100,
-- not only the five preset lengths.
alter table public.challenges drop constraint challenges_length_days_check;
alter table public.challenges add constraint challenges_length_days_check check (length_days between 3 and 100);
