-- =====================================================================
-- Only the server may hand out coins, XP and streak days.
--
-- These were callable straight from the browser. Their guard,
-- `auth.uid() is not null and auth.uid() <> p_user_id`, stops a player
-- touching someone else but not crediting themselves any amount, and it
-- waves through callers with no session at all. admin_adjust_coins had no
-- guard whatsoever.
--
-- Every legitimate caller is an edge function using the service role, or
-- another security definer function owned by postgres; neither is affected.
-- =====================================================================

revoke all on function public.grant_coins(uuid, integer, text, jsonb) from public, anon, authenticated;
revoke all on function public.grant_xp(uuid, integer) from public, anon, authenticated;
revoke all on function public.bump_streak_for_today(uuid, date) from public, anon, authenticated;
revoke all on function public.admin_adjust_coins(uuid, integer, text) from public, anon, authenticated;

grant execute on function public.grant_coins(uuid, integer, text, jsonb) to service_role;
grant execute on function public.grant_xp(uuid, integer) to service_role;
grant execute on function public.bump_streak_for_today(uuid, date) to service_role;
grant execute on function public.admin_adjust_coins(uuid, integer, text) to service_role;
