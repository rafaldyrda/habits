-- Daily reminders: per-person settings, per-device push subscriptions, and the
-- schedule that asks the "reminders" Edge Function to send what is due.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ---------- Settings (one row per person) ----------

create or replace function private.valid_tz(p_tz text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz);
$$;

create table public.reminder_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  remind_at time not null default '19:00',
  tz text not null default 'UTC' check (length(tz) <= 64 and private.valid_tz(tz)),
  lang text not null default 'en' check (lang in ('en', 'pl')),
  last_sent_on date,
  updated_at timestamptz not null default now()
);

alter table public.reminder_settings enable row level security;

create policy reminder_settings_select_own on public.reminder_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy reminder_settings_insert_own on public.reminder_settings
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy reminder_settings_update_own on public.reminder_settings
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.reminder_settings from anon, authenticated;
grant select on public.reminder_settings to authenticated;
grant insert (user_id, enabled, remind_at, tz, lang) on public.reminder_settings to authenticated;
grant update (enabled, remind_at, tz, lang) on public.reminder_settings to authenticated;
grant all on public.reminder_settings to service_role;

-- ---------- Push subscriptions (one row per phone or browser) ----------

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (
    length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
  ),
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 16 and 32),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.push_subscriptions from anon, authenticated;
grant select (id, endpoint, created_at) on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

-- Saves this device's subscription for the signed-in person. If someone else used the
-- same browser before, the subscription moves to the person signed in now.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_count integer;
begin
  if v_me is null then raise exception 'You need to sign in first.'; end if;
  select count(*) into v_count from public.push_subscriptions s where s.user_id = v_me and s.endpoint <> p_endpoint;
  if v_count >= 10 then raise exception 'Reminders are already on for 10 devices. Switch them off on one first.'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_me, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- ---------- For the sending service only ----------

-- People whose reminder time arrived within the last two hours of their own local day
-- and who have not been reminded today.
create or replace function public.reminder_due()
returns table (user_id uuid, lang text, local_day date)
language sql security definer set search_path = '' as $$
  select s.user_id, s.lang, (now() at time zone s.tz)::date
  from public.reminder_settings s
  where s.enabled
    and (now() at time zone s.tz)::time >= s.remind_at
    and (now() at time zone s.tz)::time - s.remind_at < interval '2 hours'
    and (s.last_sent_on is null or s.last_sent_on < (now() at time zone s.tz)::date)
    and exists (select 1 from public.push_subscriptions p where p.user_id = s.user_id);
$$;
revoke all on function public.reminder_due() from public, anon, authenticated;
grant execute on function public.reminder_due() to service_role;

-- The service's signing keys and its schedule password live in Vault, never in this repository.
create or replace function public.reminder_config()
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object(
    'vapid', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_vapid'),
    'cron', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_cron_secret'));
$$;
revoke all on function public.reminder_config() from public, anon, authenticated;
grant execute on function public.reminder_config() to service_role;

-- Stores the signing keys the first time the service runs. Later calls change nothing.
create or replace function public.reminder_config_init(p_vapid text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(778201);
  if not exists (select 1 from vault.secrets where name = 'reminder_vapid') then
    perform vault.create_secret(p_vapid, 'reminder_vapid');
  end if;
end $$;
revoke all on function public.reminder_config_init(text) from public, anon, authenticated;
grant execute on function public.reminder_config_init(text) to service_role;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'reminder_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'reminder_cron_secret');
  end if;
end $$;

-- Every five minutes, ask the service to send the reminders that are due.
select cron.schedule('send-reminders', '*/5 * * * *', $cron$
  select net.http_post(
    url := 'https://chksgafmoknkxgtakily.supabase.co/functions/v1/reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_cron_secret')),
    body := '{"action":"run"}'::jsonb,
    timeout_milliseconds := 25000);
$cron$);
