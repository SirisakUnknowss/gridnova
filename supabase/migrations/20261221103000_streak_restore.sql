-- Buying a broken streak back.
--
-- A streak only ever ended in silence: one busy day wiped a month of play and
-- there was nothing to do about it, which is exactly when a player stops
-- opening the app at all. This sells the streak back, once in a while, at a
-- price that scales with what was lost.
--
-- The restore puts the streak back as of YESTERDAY, so today's Daily still has
-- to be played to carry it on. Buying back a streak is a reason to play today,
-- not a way to skip it.

create table public.user_streak_restores (
  id bigserial primary key,
  user_id uuid not null references auth.users on delete cascade,
  days int not null,
  coins int not null,
  restored_at timestamptz not null default now()
);
create index on public.user_streak_restores (user_id, restored_at desc);
alter table public.user_streak_restores enable row level security;
revoke all on public.user_streak_restores from anon, authenticated;

-- One definition of the price, shared by the offer and the purchase.
create function public.streak_restore_price(p_days int)
returns int language sql immutable as $$
  select greatest(500, least(6000, p_days * 150));
$$;

-- What the player may buy right now, if anything. Read-only.
create function public.streak_restore_offer()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  v_streak int;
  v_last date;
  v_today date := (now() at time zone 'UTC')::date;
  v_last_restore timestamptz;
begin
  if uid is null then
    return jsonb_build_object('eligible', false);
  end if;

  select current_streak, last_daily_played into v_streak, v_last
    from public.user_progression where user_id = uid;

  -- Only a streak that broke on exactly one missed day, and only one worth
  -- saving. Two missed days and it is gone for good.
  if v_streak is null or v_streak < 3 or v_last is distinct from v_today - 2 then
    return jsonb_build_object('eligible', false);
  end if;

  select restored_at into v_last_restore
    from public.user_streak_restores
   where user_id = uid
   order by restored_at desc limit 1;

  if v_last_restore is not null and v_last_restore > now() - interval '30 days' then
    return jsonb_build_object('eligible', false, 'reason', 'used_recently',
                              'next_at', v_last_restore + interval '30 days');
  end if;

  return jsonb_build_object(
    'eligible', true,
    'days', v_streak,
    'price', public.streak_restore_price(v_streak)
  );
end;
$$;

create function public.restore_streak()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  v_offer jsonb;
  v_days int;
  v_price int;
  v_spend jsonb;
  v_today date := (now() at time zone 'UTC')::date;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  -- Serialize against a second tap arriving while this one is paying.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 1));

  v_offer := public.streak_restore_offer();
  if not (v_offer->>'eligible')::boolean then
    return jsonb_build_object('ok', false, 'reason', coalesce(v_offer->>'reason', 'not_eligible'));
  end if;

  v_days  := (v_offer->>'days')::int;
  v_price := (v_offer->>'price')::int;

  v_spend := public.spend_coins(uid, v_price, 'streak_restore',
                                jsonb_build_object('days', v_days));
  if not (v_spend->>'ok')::boolean then
    return jsonb_build_object('ok', false, 'reason', coalesce(v_spend->>'reason', 'spend_failed'),
                              'price', v_price, 'balance', (v_spend->>'balance')::int);
  end if;

  -- Yesterday, not today: the streak is alive again and today still counts.
  update public.user_progression
     set last_daily_played = v_today - 1,
         updated_at = now()
   where user_id = uid;

  insert into public.user_streak_restores (user_id, days, coins)
       values (uid, v_days, v_price);

  return jsonb_build_object('ok', true, 'days', v_days, 'coins', v_price,
                            'balance', (v_spend->>'balance')::int);
end;
$$;

revoke all on function public.streak_restore_price(int) from public;
revoke all on function public.streak_restore_offer() from public;
revoke all on function public.restore_streak() from public;
grant execute on function public.streak_restore_offer() to authenticated;
grant execute on function public.restore_streak() to authenticated;
