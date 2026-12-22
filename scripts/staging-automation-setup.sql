-- Staging only, once per project: what the reminder scheduler needs before
-- 20261222120000_daily_reminders.sql can run. The scheduler token is generated
-- inside the database and never leaves it. The VAPID pair is stored separately
-- as gridnova_staging_vapid_public / gridnova_staging_vapid_private (a JWK).
do $guard$ begin
  if exists (select 1 from vault.secrets where name = 'gridnova_production_scheduler') then
    raise exception 'Staging setup must not run on production';
  end if;
end $guard$;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'gridnova_staging_scheduler')
 where not exists (select 1 from vault.secrets where name = 'gridnova_staging_scheduler');

create or replace function public.staging_automation_config() returns jsonb
language sql security definer set search_path = '' as $fn$
  select jsonb_build_object(
    'scheduler_token', (select decrypted_secret from vault.decrypted_secrets where name = 'gridnova_staging_scheduler'),
    'vapid_public', (select decrypted_secret from vault.decrypted_secrets where name = 'gridnova_staging_vapid_public'),
    'vapid_private', (select decrypted_secret::jsonb from vault.decrypted_secrets where name = 'gridnova_staging_vapid_private'));
$fn$;
revoke all on function public.staging_automation_config() from public, anon, authenticated;
grant execute on function public.staging_automation_config() to service_role;
