-- Browser roles cannot upsert visitor_sessions on the isolated staging schema.
-- Keep the first identity of the UTC day without granting access to other visits.
create function public.record_activation_visit(p_session_id uuid)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.visitor_sessions(session_id,visited_date,is_guest,user_id)
  select p_session_id,(now() at time zone 'UTC')::date, member is null, member
  from (select case when coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
                     then null else auth.uid() end as member) as identity_at_entry
  on conflict (session_id,visited_date) do nothing;
$$;
revoke all on function public.record_activation_visit(uuid) from public;
grant execute on function public.record_activation_visit(uuid) to anon,authenticated;
