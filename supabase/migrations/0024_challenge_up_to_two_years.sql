-- A challenge that ends on a chosen date can now run for up to two years (731 days), not 100 days.
alter table public.challenges drop constraint challenges_length_days_check;
alter table public.challenges add constraint challenges_length_days_check check (length_days between 3 and 731);
