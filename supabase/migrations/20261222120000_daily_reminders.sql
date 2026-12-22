-- =====================================================================
-- Daily reminders that actually arrive, on staging and production alike.
--
-- Production's reminder job has been calling a project that no longer
-- exists, and the function behind it could not encrypt a push message.
-- Staging had a working sender locked to staging-only RPCs. These replace
-- both with one environment-neutral pair.
--
-- Deploy send-push-reminders BEFORE running this: the job below starts
-- calling it, and the previous versions do not know these functions.
-- =====================================================================

create table public.reminder_deliveries (
  token_id      uuid not null,
  reminder_date date not null,
  streak        int not null default 0,
  status        int not null default 0,
  claimed_at    timestamptz not null default now(),
  finished_at   timestamptz,
  primary key (token_id, reminder_date)
);
alter table public.reminder_deliveries enable row level security;
revoke all on public.reminder_deliveries from public, anon, authenticated;
grant all on public.reminder_deliveries to service_role;

-- Hands out subscriptions due a reminder and leases them, so overlapping runs
-- never send twice. A failed send can be claimed again after ten minutes.
create function public.claim_daily_reminders()
returns table (id uuid, token text, p256dh text, auth text, reminder_date date, streak int)
language sql security definer set search_path = '' as $$
  with today as (select (now() at time zone 'UTC')::date as d),
  candidates as (
    select t.id, t.token, t.p256dh, t.auth, today.d as reminder_date,
           -- current_streak goes stale after a break; only yesterday's play
           -- means there is still something to lose today.
           case when p.last_daily_played = today.d - 1 then coalesce(p.current_streak, 0) else 0 end as streak
      from today
      join public.push_tokens t on t.platform = 'web'
       and coalesce(t.p256dh, '') <> '' and coalesce(t.auth, '') <> ''
      join auth.users u on u.id = t.user_id and not coalesce(u.is_anonymous, false)
      join public.user_settings s on s.user_id = t.user_id and s.notifications_daily
      left join public.user_progression p on p.user_id = t.user_id
     where exists (select 1 from public.daily_puzzles dp where dp.date = today.d)
       and p.last_daily_played is distinct from today.d
       and not exists (select 1 from public.daily_leaderboard l
                        where l.user_id = t.user_id and l.date = today.d)
       and not exists (select 1 from public.reminder_deliveries r
                        where r.token_id = t.id and r.reminder_date = today.d
                          and (r.status between 200 and 299 or r.claimed_at > now() - interval '10 minutes'))
     order by t.id
     limit 200
  ),
  claimed as (
    insert into public.reminder_deliveries as r (token_id, reminder_date, streak)
    select c.id, c.reminder_date, c.streak from candidates c
    on conflict (token_id, reminder_date) do update
      set claimed_at = now(), status = 0, finished_at = null, streak = excluded.streak
      where r.status not between 200 and 299
        and r.claimed_at <= now() - interval '10 minutes'
    returning r.token_id
  )
  select c.id, c.token, c.p256dh, c.auth, c.reminder_date, c.streak
    from candidates c join claimed on claimed.token_id = c.id;
$$;

create function public.finish_daily_reminder(p_token_id uuid, p_date date, p_status int)
returns void language sql security definer set search_path = '' as $$
  update public.reminder_deliveries
     set status = p_status, finished_at = now()
   where token_id = p_token_id and reminder_date = p_date;
$$;

revoke all on function public.claim_daily_reminders() from public, anon, authenticated;
revoke all on function public.finish_daily_reminder(uuid, date, int) from public, anon, authenticated;
grant execute on function public.claim_daily_reminders() to service_role;
grant execute on function public.finish_daily_reminder(uuid, date, int) to service_role;

-- 12:00-12:50 UTC is 19:00-19:50 in Thailand: evening, with twelve hours left
-- before the puzzle resets. Repeated runs only pick up what is still unsent.
do $do$
declare
  v_ref text;
  v_secret text;
begin
  if exists (select 1 from vault.secrets where name = 'gridnova_production_scheduler') then
    v_ref := 'sqjllqilozhxbzvfjhra'; v_secret := 'gridnova_production_scheduler';
  elsif exists (select 1 from vault.secrets where name = 'gridnova_staging_scheduler') then
    v_ref := 'ovonfkjwhckjgqozcsso'; v_secret := 'gridnova_staging_scheduler';
  else
    raise exception 'No GridNova scheduler credential in this project';
  end if;

  perform cron.unschedule(jobid) from cron.job
    where jobname in ('send-daily-push-reminders', 'gridnova-staging-daily-reminder');

  perform cron.schedule('gridnova-daily-reminder', '*/10 12 * * *', format($job$
    select net.http_post(
      url := %L,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-gridnova-scheduler', (select decrypted_secret from vault.decrypted_secrets where name = %L)),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000);
  $job$, 'https://' || v_ref || '.supabase.co/functions/v1/send-push-reminders', v_secret));
end;
$do$;
