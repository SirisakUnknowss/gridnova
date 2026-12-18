-- Streak milestones paid out in coins.
--
-- bump_streak_for_today has returned is_new_milestone since the first release
-- and nobody ever paid it: a streak was a number that did nothing. This pays it,
-- once per milestone per account, and the server owns the price map.

create table public.user_streak_milestones (
  user_id uuid references auth.users on delete cascade,
  milestone int not null,
  coins int not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, milestone)
);
alter table public.user_streak_milestones enable row level security;
revoke all on public.user_streak_milestones from anon, authenticated;

create function public.claim_streak_milestone()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  v_streak int;
  v_last date;
  v_coins int;
  v_balance int;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  select current_streak, last_daily_played
    into v_streak, v_last
    from public.user_progression
   where user_id = uid;

  -- Only a streak extended today can be claimed. Without this, a player whose
  -- streak broke months ago could still collect the milestone it ended on.
  if v_streak is null
     or v_last is distinct from (now() at time zone 'UTC')::date then
    return jsonb_build_object('ok', true, 'awarded', false);
  end if;

  v_coins := case v_streak
    when 3   then 100
    when 7   then 300
    when 14  then 700
    when 30  then 1800
    when 50  then 3000
    when 100 then 7000
    when 200 then 15000
    when 365 then 30000
    else null
  end;
  if v_coins is null then
    return jsonb_build_object('ok', true, 'awarded', false);
  end if;

  insert into public.user_streak_milestones (user_id, milestone, coins)
       values (uid, v_streak, v_coins)
  on conflict (user_id, milestone) do nothing;

  -- Already collected on an earlier device or an earlier call today.
  if not found then
    return jsonb_build_object('ok', true, 'awarded', false, 'milestone', v_streak);
  end if;

  v_balance := public.grant_coins(
    uid, v_coins, 'streak_milestone', jsonb_build_object('milestone', v_streak)
  );

  return jsonb_build_object(
    'ok', true, 'awarded', true,
    'milestone', v_streak, 'coins', v_coins, 'balance', v_balance
  );
end;
$$;
revoke all on function public.claim_streak_milestone() from public;
grant execute on function public.claim_streak_milestone() to authenticated;
