-- =====================================================================
-- Expand Daily Quests (19 -> 47 quests) + Category-Balanced Randomizer
--
-- Goals:
-- 1. Reduce Practice-mode dominance by adding quests across Time Attack,
--    Random Mode, Daily Puzzle skill runs, Monthly Challenge, daily coins,
--    daily XP, score milestones, flawless runs, and cross-mode variety.
-- 2. Replace flat per-tier md5 sampling with a category-balanced picker:
--    the 5 daily quests (2 Tier 1 + 2 Tier 2 + 1 Tier 3) always span 5
--    distinct categories (so at most 1 Practice quest per day, etc.) and
--    deprioritize quests the player already got yesterday.
-- 3. Track daily XP (`user_daily_xp`) and daily Random Mode wins/streaks
--    (`random_mode_stats.daily_*`) server-side so all new triggers are
--    fully authoritative.
-- 4. Recompute quest progress inside `seed_daily_quests` so progress from
--    earlier in the day (or from Monthly Challenge / Achievements / Weekly
--    Quests) is reflected immediately when the player opens Quests.
-- =====================================================================

-- 1. Daily XP ledger (used by `earn_xp` daily quests)
CREATE TABLE IF NOT EXISTS public.user_daily_xp (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  xp_earned INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date)
);

ALTER TABLE public.user_daily_xp ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own daily xp" ON public.user_daily_xp;
CREATE POLICY "Users can view own daily xp"
  ON public.user_daily_xp FOR SELECT
  USING (auth.uid() = user_id);

-- Keep the softened 100 * L^1.4 curve from 20260905143418_soften_level_curve_1_4.sql
-- and record positive XP grants into user_daily_xp.
CREATE OR REPLACE FUNCTION public.grant_xp(p_user_id uuid, p_amount integer)
 RETURNS TABLE(new_xp bigint, new_level integer, leveled_up boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_xp BIGINT;
  v_level INTEGER;
  v_old_level INTEGER;
  v_xp_for_level INTEGER;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  SELECT xp, level INTO v_xp, v_old_level FROM user_progression WHERE user_id = p_user_id;
  IF v_xp IS NULL THEN
    RAISE EXCEPTION 'progression not found for user';
  END IF;
  v_xp := v_xp + p_amount;
  v_level := v_old_level;
  LOOP
    IF v_level >= 100 THEN EXIT; END IF;
    v_xp_for_level := floor(100 * power(v_level, 1.4));
    IF v_xp < v_xp_for_level THEN EXIT; END IF;
    v_xp := v_xp - v_xp_for_level;
    v_level := v_level + 1;
  END LOOP;
  UPDATE user_progression
  SET xp = v_xp, level = v_level, updated_at = now()
  WHERE user_id = p_user_id;

  IF p_amount > 0 THEN
    INSERT INTO user_daily_xp (user_id, date, xp_earned)
    VALUES (p_user_id, (now() AT TIME ZONE 'UTC')::date, p_amount)
    ON CONFLICT (user_id, date) DO UPDATE
    SET xp_earned = user_daily_xp.xp_earned + EXCLUDED.xp_earned;
  END IF;

  RETURN QUERY SELECT v_xp, v_level, v_level > v_old_level;
END;
$function$;

-- 2. Track per-day Random Mode wins & best streak reached today
ALTER TABLE public.random_mode_stats
  ADD COLUMN IF NOT EXISTS daily_wins INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS daily_best_streak INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS daily_date DATE;

CREATE OR REPLACE FUNCTION public.record_random_mode_result(p_user_id uuid, p_won boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_current int;
  v_longest int;
  v_total int;
  v_today date := (now() AT TIME ZONE 'UTC')::date;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  INSERT INTO random_mode_stats (
    user_id, current_win_streak, longest_win_streak, total_played,
    daily_wins, daily_best_streak, daily_date, updated_at
  )
  VALUES (
    p_user_id,
    CASE WHEN p_won THEN 1 ELSE 0 END,
    CASE WHEN p_won THEN 1 ELSE 0 END,
    1,
    CASE WHEN p_won THEN 1 ELSE 0 END,
    CASE WHEN p_won THEN 1 ELSE 0 END,
    v_today,
    now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    current_win_streak = CASE WHEN p_won THEN random_mode_stats.current_win_streak + 1 ELSE 0 END,
    longest_win_streak = GREATEST(
      random_mode_stats.longest_win_streak,
      CASE WHEN p_won THEN random_mode_stats.current_win_streak + 1 ELSE 0 END
    ),
    total_played = random_mode_stats.total_played + 1,
    daily_wins = CASE
      WHEN random_mode_stats.daily_date = v_today
        THEN random_mode_stats.daily_wins + CASE WHEN p_won THEN 1 ELSE 0 END
      ELSE CASE WHEN p_won THEN 1 ELSE 0 END
    END,
    daily_best_streak = CASE
      WHEN random_mode_stats.daily_date = v_today
        THEN GREATEST(
          random_mode_stats.daily_best_streak,
          CASE WHEN p_won THEN random_mode_stats.current_win_streak + 1 ELSE 0 END
        )
      ELSE CASE WHEN p_won THEN random_mode_stats.current_win_streak + 1 ELSE 0 END
    END,
    daily_date = v_today,
    updated_at = now()
  RETURNING current_win_streak, longest_win_streak, total_played
  INTO v_current, v_longest, v_total;

  PERFORM recompute_daily_quests(p_user_id, v_today);

  RETURN jsonb_build_object(
    'current_win_streak', v_current,
    'longest_win_streak', v_longest,
    'total_played', v_total
  );
END;
$function$;

-- 3. Generic progress engine supporting all modes, economy, score, and variety triggers
CREATE OR REPLACE FUNCTION public.recompute_daily_quests(p_user_id uuid, p_date date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  q record;
  v_progress int;
  v_level text;
  v_mode text;
  v_secs int;
  v_rank int;
  v_my_score int;
  v_my_time int;
  v_random_wins int;
  v_practice_wins int;
BEGIN
  FOR q IN
    SELECT * FROM user_daily_quests
    WHERE user_id = p_user_id AND date = p_date AND claimed_at IS NULL
  LOOP
    v_progress := q.progress;

    IF q.trigger_type = 'login' THEN
      v_progress := q.target;

    ELSIF q.trigger_type = 'play_any' THEN
      SELECT
        (SELECT count(*) FROM user_game_history
         WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date)
        +
        (SELECT count(*) FROM monthly_completions
         WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date)
      INTO v_progress;

    ELSIF q.trigger_type = 'play_daily' THEN
      SELECT count(*) INTO v_progress FROM user_game_history
        WHERE user_id = p_user_id AND mode = 'daily'
          AND (completed_at AT TIME ZONE 'UTC')::date = p_date;

    ELSIF q.trigger_type = 'play_practice' THEN
      SELECT count(*) INTO v_progress FROM user_game_history
        WHERE user_id = p_user_id AND mode = 'practice'
          AND (completed_at AT TIME ZONE 'UTC')::date = p_date;

    ELSIF q.trigger_type = 'play_level' THEN
      SELECT count(*) INTO v_progress FROM user_game_history
        WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date
          AND mode = 'practice'
          AND level = q.trigger_param::difficulty_enum;

    ELSIF q.trigger_type = 'play_time_attack' THEN
      SELECT count(*) INTO v_progress FROM time_attack_leaderboard
        WHERE user_id = p_user_id
          AND (created_at AT TIME ZONE 'UTC')::date = p_date
          AND (q.trigger_param IS NULL OR tier = q.trigger_param);

    ELSIF q.trigger_type = 'time_attack_margin' THEN
      SELECT count(*) INTO v_progress FROM time_attack_leaderboard
        WHERE user_id = p_user_id
          AND (created_at AT TIME ZONE 'UTC')::date = p_date
          AND seconds_left >= q.trigger_param::int;

    ELSIF q.trigger_type = 'play_random' THEN
      SELECT daily_wins INTO v_progress FROM random_mode_stats
        WHERE user_id = p_user_id AND daily_date = p_date;

    ELSIF q.trigger_type = 'random_streak' THEN
      SELECT daily_best_streak INTO v_progress FROM random_mode_stats
        WHERE user_id = p_user_id AND daily_date = p_date;

    ELSIF q.trigger_type = 'play_monthly' THEN
      SELECT count(*) INTO v_progress FROM monthly_completions
        WHERE user_id = p_user_id
          AND (completed_at AT TIME ZONE 'UTC')::date = p_date;

    ELSIF q.trigger_type = 'earn_coins' THEN
      SELECT COALESCE(SUM(amount), 0)::int INTO v_progress FROM coin_transactions
        WHERE user_id = p_user_id
          AND amount > 0
          AND (created_at AT TIME ZONE 'UTC')::date = p_date;

    ELSIF q.trigger_type = 'earn_xp' THEN
      SELECT xp_earned INTO v_progress FROM user_daily_xp
        WHERE user_id = p_user_id AND date = p_date;

    ELSIF q.trigger_type = 'score_single' THEN
      SELECT COALESCE(MAX(score), 0)::int INTO v_progress FROM user_game_history
        WHERE user_id = p_user_id
          AND (completed_at AT TIME ZONE 'UTC')::date = p_date;

    ELSIF q.trigger_type = 'score_total' THEN
      SELECT COALESCE(SUM(score), 0)::int INTO v_progress FROM user_game_history
        WHERE user_id = p_user_id
          AND (completed_at AT TIME ZONE 'UTC')::date = p_date;

    ELSIF q.trigger_type = 'win_no_hint' THEN
      IF q.trigger_param IS NULL THEN
        SELECT count(*) INTO v_progress FROM user_game_history
          WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date
            AND hints_used = 0;
      ELSIF q.trigger_param LIKE 'mode:%' THEN
        v_mode := substr(q.trigger_param, 6);
        SELECT count(*) INTO v_progress FROM user_game_history
          WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date
            AND hints_used = 0 AND mode = v_mode;
      ELSE
        SELECT count(*) INTO v_progress FROM user_game_history
          WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date
            AND hints_used = 0 AND mode = 'practice'
            AND level = q.trigger_param::difficulty_enum;
      END IF;

    ELSIF q.trigger_type = 'win_no_mistake' THEN
      IF q.trigger_param IS NULL THEN
        SELECT count(*) INTO v_progress FROM user_game_history
          WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date
            AND mistakes = 0;
      ELSIF q.trigger_param LIKE 'mode:%' THEN
        v_mode := substr(q.trigger_param, 6);
        SELECT count(*) INTO v_progress FROM user_game_history
          WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date
            AND mistakes = 0 AND mode = v_mode;
      ELSE
        SELECT count(*) INTO v_progress FROM user_game_history
          WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date
            AND mistakes = 0 AND mode = 'practice'
            AND level = q.trigger_param::difficulty_enum;
      END IF;

    ELSIF q.trigger_type = 'win_flawless' THEN
      IF q.trigger_param IS NULL THEN
        SELECT count(*) INTO v_progress FROM user_game_history
          WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date
            AND mistakes = 0 AND hints_used = 0;
      ELSIF q.trigger_param LIKE 'mode:%' THEN
        v_mode := substr(q.trigger_param, 6);
        SELECT count(*) INTO v_progress FROM user_game_history
          WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date
            AND mistakes = 0 AND hints_used = 0 AND mode = v_mode;
      ELSE
        SELECT count(*) INTO v_progress FROM user_game_history
          WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date
            AND mistakes = 0 AND hints_used = 0 AND mode = 'practice'
            AND level = q.trigger_param::difficulty_enum;
      END IF;

    ELSIF q.trigger_type = 'win_fast' THEN
      v_level := split_part(q.trigger_param, ':', 1);
      v_secs  := split_part(q.trigger_param, ':', 2)::int;
      SELECT count(*) INTO v_progress FROM user_game_history
        WHERE user_id = p_user_id AND (completed_at AT TIME ZONE 'UTC')::date = p_date
          AND time_seconds <= v_secs
          AND (v_level = '' OR (mode = 'practice' AND level = v_level::difficulty_enum));

    ELSIF q.trigger_type = 'leaderboard_rank' THEN
      SELECT score, time_seconds INTO v_my_score, v_my_time
        FROM daily_leaderboard WHERE user_id = p_user_id AND date = p_date LIMIT 1;
      IF v_my_score IS NULL THEN
        v_progress := 0;
      ELSE
        SELECT 1 + count(*) INTO v_rank FROM daily_leaderboard o
          WHERE o.date = p_date
            AND (o.score > v_my_score OR (o.score = v_my_score AND o.time_seconds < v_my_time));
        v_progress := CASE WHEN v_rank <= q.trigger_param::int THEN q.target ELSE 0 END;
      END IF;

    ELSIF q.trigger_type = 'play_modes_variety' THEN
      -- Random Mode wins also log a 'practice' row in user_game_history, so
      -- only count Practice as a separate mode when there are more practice
      -- completions than Random wins today.
      SELECT COALESCE(daily_wins, 0) INTO v_random_wins
        FROM random_mode_stats
        WHERE user_id = p_user_id AND daily_date = p_date;
      v_random_wins := COALESCE(v_random_wins, 0);

      SELECT count(*) INTO v_practice_wins
        FROM user_game_history
        WHERE user_id = p_user_id AND mode = 'practice'
          AND (completed_at AT TIME ZONE 'UTC')::date = p_date;

      v_progress :=
        (CASE WHEN EXISTS (
          SELECT 1 FROM user_game_history
          WHERE user_id = p_user_id AND mode = 'daily'
            AND (completed_at AT TIME ZONE 'UTC')::date = p_date
        ) THEN 1 ELSE 0 END)
        + (CASE WHEN EXISTS (
          SELECT 1 FROM time_attack_leaderboard
          WHERE user_id = p_user_id
            AND (created_at AT TIME ZONE 'UTC')::date = p_date
        ) THEN 1 ELSE 0 END)
        + (CASE WHEN v_random_wins > 0 THEN 1 ELSE 0 END)
        + (CASE WHEN v_practice_wins > v_random_wins THEN 1 ELSE 0 END)
        + (CASE WHEN EXISTS (
          SELECT 1 FROM monthly_completions
          WHERE user_id = p_user_id
            AND (completed_at AT TIME ZONE 'UTC')::date = p_date
        ) THEN 1 ELSE 0 END);

    ELSIF q.trigger_type = 'play_levels_variety' THEN
      SELECT count(DISTINCT level) INTO v_progress FROM user_game_history
        WHERE user_id = p_user_id
          AND (completed_at AT TIME ZONE 'UTC')::date = p_date;

    ELSE
      CONTINUE;
    END IF;

    v_progress := LEAST(COALESCE(v_progress, 0), q.target);

    UPDATE user_daily_quests
    SET progress = v_progress,
        completed_at = COALESCE(completed_at, CASE WHEN v_progress >= q.target THEN now() END)
    WHERE user_id = p_user_id AND date = p_date AND quest_id = q.quest_id AND claimed_at IS NULL;
  END LOOP;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.recompute_daily_quests(uuid, date) TO service_role;

-- 4. Category-balanced deterministic daily quest seeder (47 quests across 11 categories)
CREATE OR REPLACE FUNCTION public.seed_daily_quests(p_date date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_yesterday_ids text[];
  v_has_monthly boolean := false;
BEGIN
  IF v_user_id IS NULL THEN RETURN; END IF;

  IF EXISTS (SELECT 1 FROM user_daily_quests WHERE user_id = v_user_id AND date = p_date) THEN
    PERFORM recompute_daily_quests(v_user_id, p_date);
    RETURN;
  END IF;

  SELECT COALESCE(array_agg(quest_id), ARRAY[]::text[])
    INTO v_yesterday_ids
    FROM user_daily_quests
   WHERE user_id = v_user_id AND date = p_date - 1;

  SELECT EXISTS (
    SELECT 1 FROM monthly_private.collections
    WHERE p_date BETWEEN starts_on AND ends_on
  ) INTO v_has_monthly;

  WITH catalog(tier, category, quest_id, target, reward_coin, reward_xp, trigger_type, trigger_param, description) AS (
    VALUES
      -- Tier 1 (15 quests across 11 categories)
      (1, 'daily',       't1_daily',      1,    7,  15, 'play_daily',          NULL,         'Play today''s Daily Puzzle'),
      (1, 'volume',      't1_login',      1,    3,  10, 'login',               NULL,         'Open the app today'),
      (1, 'volume',      't1_play_any',   1,    5,  15, 'play_any',            NULL,         'Finish any game'),
      (1, 'practice',    't1_easy',       1,    5,  15, 'play_level',          'easy',       'Finish an Easy Practice game'),
      (1, 'practice',    't1_practice',   1,    5,  15, 'play_practice',       NULL,         'Play a Practice game'),
      (1, 'practice',    't1_medium',     1,    6,  20, 'play_level',          'medium',     'Finish a Medium Practice game'),
      (1, 'time_attack', 't1_ta_any',     1,    7,  20, 'play_time_attack',    NULL,         'Finish a Time Attack run'),
      (1, 'time_attack', 't1_ta_sprint',  1,    7,  20, 'play_time_attack',    'sprint',     'Complete a Time Attack Sprint'),
      (1, 'random',      't1_random_win', 1,    7,  20, 'play_random',         NULL,         'Win a Random Mode game'),
      (1, 'monthly',     't1_monthly',    1,    8,  20, 'play_monthly',        NULL,         'Complete a Monthly Challenge puzzle'),
      (1, 'coins',       't1_coins_50',   50,   8,  15, 'earn_coins',          NULL,         'Earn 50 coins today'),
      (1, 'xp',          't1_xp_300',     300,  8,  20, 'earn_xp',             NULL,         'Earn 300 XP today'),
      (1, 'score',       't1_score_2000', 2000, 7,  20, 'score_single',        NULL,         'Score 2,000+ points in one game'),
      (1, 'variety',     't1_modes_2',    2,    8,  25, 'play_modes_variety',  NULL,         'Play 2 different game modes today'),
      (1, 'skill',       't1_fast_any',   1,    7,  20, 'win_fast',            ':360',       'Finish any game under 6 min'),

      -- Tier 2 (16 quests across 10 categories)
      (2, 'volume',      't2_play3',           3,    12, 35, 'play_any',            NULL,         'Finish 3 games today'),
      (2, 'practice',    't2_easy2',           2,    10, 25, 'play_level',          'easy',       'Finish 2 Easy Practice games'),
      (2, 'skill',       't2_nohint',          1,    15, 35, 'win_no_hint',         NULL,         'Win a game without using hints'),
      (2, 'skill',       't2_nomistake',       1,    12, 35, 'win_no_mistake',      NULL,         'Win a game with no mistakes'),
      (2, 'practice',    't2_fast_easy',       1,    12, 30, 'win_fast',            'easy:300',   'Finish an Easy Practice game under 5 min'),
      (2, 'practice',    't2_practice3',       3,    10, 30, 'play_practice',       NULL,         'Play 3 Practice games'),
      (2, 'time_attack', 't2_ta_rush',         1,    15, 40, 'play_time_attack',    'rush',       'Complete a Time Attack Rush'),
      (2, 'time_attack', 't2_ta_2',            2,    16, 45, 'play_time_attack',    NULL,         'Finish 2 Time Attack runs'),
      (2, 'time_attack', 't2_ta_margin_60',    1,    15, 40, 'time_attack_margin',  '60',         'Finish Time Attack with 60s+ left'),
      (2, 'random',      't2_random_2',        2,    15, 40, 'play_random',         NULL,         'Win 2 Random Mode games'),
      (2, 'random',      't2_random_streak2',  2,    16, 45, 'random_streak',       NULL,         'Reach a 2-win streak in Random Mode'),
      (2, 'daily',       't2_daily_clean',     1,    16, 45, 'win_no_mistake',      'mode:daily', 'Finish today''s Daily Puzzle with no mistakes'),
      (2, 'coins',       't2_coins_100',       100,  15, 35, 'earn_coins',          NULL,         'Earn 100 coins today'),
      (2, 'xp',          't2_xp_600',          600,  15, 40, 'earn_xp',             NULL,         'Earn 600 XP today'),
      (2, 'score',       't2_score_total_6000',6000, 15, 40, 'score_total',         NULL,         'Earn 6,000 total score today'),
      (2, 'variety',     't2_levels_2',        2,    14, 35, 'play_levels_variety', NULL,         'Win games on 2 different difficulties'),

      -- Tier 3 (16 quests across 10 categories)
      (3, 'practice',    't3_hard',              1,     27, 75,  'play_level',         'hard',            'Finish a Hard Practice game'),
      (3, 'practice',    't3_expert',            1,     37, 120, 'play_level',         'expert',          'Finish an Expert Practice game'),
      (3, 'practice',    't3_perfect_expert',    1,     45, 135, 'win_no_mistake',     'expert',          'Finish an Expert Practice game with no mistakes'),
      (3, 'practice',    't3_fast_medium',       1,     22, 60,  'win_fast',           'medium:240',      'Finish a Medium Practice game under 4 min'),
      (3, 'daily',       't3_top500',            1,     30, 70,  'leaderboard_rank',   '500',             'Reach Daily Leaderboard top 500'),
      (3, 'daily',       't3_top100',            1,     60, 130, 'leaderboard_rank',   '100',             'Reach Daily Leaderboard top 100'),
      (3, 'daily',       't3_daily_flawless',    1,     35, 110, 'win_flawless',       'mode:daily',      'Win Daily Puzzle with no mistakes or hints'),
      (3, 'volume',      't3_play5',             5,     30, 80,  'play_any',           NULL,              'Finish 5 games today'),
      (3, 'time_attack', 't3_ta_marathon',       1,     35, 110, 'play_time_attack',   'marathon',        'Complete a Time Attack Marathon'),
      (3, 'time_attack', 't3_ta_flawless',       1,     32, 100, 'win_flawless',       'mode:time-attack','Win Time Attack with no mistakes or hints'),
      (3, 'random',      't3_random_streak3',    3,     35, 110, 'random_streak',      NULL,              'Reach a 3-win streak in Random Mode'),
      (3, 'skill',       't3_flawless_2',        2,     32, 100, 'win_flawless',       NULL,              'Win 2 flawless games (no mistakes or hints)'),
      (3, 'coins',       't3_coins_200',         200,   30, 85,  'earn_coins',         NULL,              'Earn 200 coins today'),
      (3, 'xp',          't3_xp_1000',           1000,  32, 100, 'earn_xp',            NULL,              'Earn 1,000 XP today'),
      (3, 'score',       't3_score_total_12000', 12000, 32, 95,  'score_total',        NULL,              'Earn 12,000 total score today'),
      (3, 'variety',     't3_modes_3',           3,     35, 110, 'play_modes_variety', NULL,              'Play 3 different game modes today')
  ),
  eligible AS (
    SELECT *
    FROM catalog
    WHERE category <> 'monthly' OR v_has_monthly
  ),
  -- Pick one representative quest per (tier, category), deprioritizing yesterday's quests
  per_category AS (
    SELECT
      *,
      row_number() OVER (
        PARTITION BY tier, category
        ORDER BY
          (quest_id = ANY(v_yesterday_ids)) ASC,
          md5(v_user_id::text || ':' || p_date::text || ':' || quest_id)
      ) AS cat_rn
    FROM eligible
  ),
  one_per_cat AS (
    SELECT * FROM per_category WHERE cat_rn = 1
  ),
  pick_t3 AS (
    SELECT *
    FROM one_per_cat
    WHERE tier = 3
    ORDER BY
      (quest_id = ANY(v_yesterday_ids)) ASC,
      md5(v_user_id::text || ':' || p_date::text || ':t3:' || category)
    LIMIT 1
  ),
  pick_t2 AS (
    SELECT *
    FROM one_per_cat
    WHERE tier = 2
      AND category NOT IN (SELECT category FROM pick_t3)
    ORDER BY
      (quest_id = ANY(v_yesterday_ids)) ASC,
      md5(v_user_id::text || ':' || p_date::text || ':t2:' || category)
    LIMIT 2
  ),
  pick_t1 AS (
    SELECT *
    FROM one_per_cat
    WHERE tier = 1
      AND category NOT IN (SELECT category FROM pick_t3 UNION SELECT category FROM pick_t2)
    ORDER BY
      (quest_id = ANY(v_yesterday_ids)) ASC,
      md5(v_user_id::text || ':' || p_date::text || ':t1:' || category)
    LIMIT 2
  ),
  picked AS (
    SELECT * FROM pick_t1
    UNION ALL
    SELECT * FROM pick_t2
    UNION ALL
    SELECT * FROM pick_t3
  )
  INSERT INTO user_daily_quests
    (user_id, date, quest_id, tier, target, reward_coin, reward_xp,
     trigger_type, trigger_param, description, progress, completed_at)
  SELECT
    v_user_id, p_date, p.quest_id, p.tier, p.target, p.reward_coin, p.reward_xp,
    p.trigger_type, p.trigger_param, p.description,
    CASE WHEN p.trigger_type = 'login' THEN p.target ELSE 0 END,
    CASE WHEN p.trigger_type = 'login' THEN now() ELSE NULL END
  FROM picked p
  ON CONFLICT (user_id, date, quest_id) DO NOTHING;

  PERFORM recompute_daily_quests(v_user_id, p_date);
END;
$function$;
