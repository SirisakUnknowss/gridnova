-- =====================================================================
-- Pay the level-up bonus.
--
-- The level-up popup has promised 50 coins per level since launch, but
-- nothing ever paid them. Paying inside grant_xp covers every source of XP
-- (Daily, Practice, Time Attack, quests) with one rule.
--
-- LEVEL_UP_COINS in src/lib/level.ts mirrors the 50 below for display.
--
-- Not retroactive: levels gained before this migration stay unpaid.
-- =====================================================================

create or replace function public.grant_xp(p_user_id uuid, p_amount integer)
returns table(new_xp bigint, new_level integer, leveled_up boolean)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_xp bigint;
  v_level integer;
  v_old_level integer;
  v_xp_for_level integer;
begin
  if auth.uid() is not null and auth.uid() <> p_user_id then
    raise exception 'forbidden';
  end if;

  -- Locked so two grants landing together cannot both see the old level and
  -- pay for the same level-up twice.
  select xp, level into v_xp, v_old_level
    from user_progression where user_id = p_user_id for update;
  if v_xp is null then
    raise exception 'progression not found for user';
  end if;

  v_xp := v_xp + p_amount;
  v_level := v_old_level;
  loop
    if v_level >= 100 then exit; end if;
    v_xp_for_level := floor(100 * power(v_level, 1.4));
    if v_xp < v_xp_for_level then exit; end if;
    v_xp := v_xp - v_xp_for_level;
    v_level := v_level + 1;
  end loop;

  update user_progression
     set xp = v_xp, level = v_level, updated_at = now()
   where user_id = p_user_id;

  if p_amount > 0 then
    insert into user_daily_xp (user_id, date, xp_earned)
    values (p_user_id, (now() at time zone 'UTC')::date, p_amount)
    on conflict (user_id, date) do update
    set xp_earned = user_daily_xp.xp_earned + excluded.xp_earned;

    -- Only for XP actually earned: curve changes re-level everyone with a
    -- zero grant, and that must not hand out coins.
    if v_level > v_old_level then
      perform grant_coins(p_user_id, 50 * (v_level - v_old_level), 'level_up_bonus',
                          jsonb_build_object('from_level', v_old_level, 'to_level', v_level));
    end if;
  end if;

  return query select v_xp, v_level, v_level > v_old_level;
end;
$function$;
