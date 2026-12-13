create table public.run_hearts (
  user_id uuid references auth.users on delete cascade,
  run_id uuid,
  mode text not null,
  consumed boolean not null,
  closed boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, run_id)
);
alter table public.run_hearts enable row level security;
revoke all on public.run_hearts from anon, authenticated;

create function public.run_heart(p_run uuid, p_mode text, p_action text, p_owner uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  r public.run_hearts;
  result jsonb;
  ev public.heart_events;
begin
  if uid is null or uid is distinct from p_owner or p_run is null
     or p_mode is null or p_mode not in ('time-attack','daily')
     or p_action is null or p_action not in ('start','cancel','win','legacy') then
    raise exception 'Invalid run';
  end if;
  -- Serialize even a cancellation arriving before a delayed start.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  select * into r from public.run_hearts where user_id=uid and run_id=p_run;
  if p_action='legacy' and p_mode='daily' then
    -- Old saves have no receipt. Only the most recent unambiguous Daily debit qualifies.
    if p_run <> ('00000000-0000-4000-8000-0000' || to_char(now() at time zone 'UTC','YYYYMMDD'))::uuid
       or r.run_id is not null then return '{"ok":true}'; end if;
    select * into ev from public.heart_events where user_id=uid
      and (mode='daily' or event_type in ('refund','refill_full'))
      and created_at >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC'
      order by id desc limit 1;
    if ev.event_type='consume' and not exists (
      select 1 from public.run_hearts where user_id=uid and mode='daily' and created_at>=ev.created_at
    ) then
      insert into public.run_hearts(user_id,run_id,mode,consumed,closed)
        values(uid,p_run,p_mode,true,true);
      perform public.refund_heart();
    end if;
    return '{"ok":true}';
  end if;
  if r.run_id is not null and r.mode<>p_mode then raise exception 'Run mismatch'; end if;
  if p_action='start' then
    if r.run_id is not null then
      return jsonb_build_object('ok',not r.closed,'consumed',r.consumed and not r.closed);
    end if;
    if p_mode='time-attack' and not exists (
      select 1 from public.time_attack_tickets where id=p_run and user_id=uid
        and consumed_at is null and issued_at > now()-interval '1 minute'
    ) then raise exception 'Invalid ticket'; end if;
    result := public.consume_heart(p_mode)::jsonb;
    if (result->>'ok')::boolean then
      insert into public.run_hearts(user_id,run_id,mode,consumed)
        values(uid,p_run,p_mode,(result->>'consumed')::boolean);
    end if;
    return result;
  end if;
  if p_action='cancel' and r.run_id is null then
    insert into public.run_hearts(user_id,run_id,mode,consumed,closed)
      values(uid,p_run,p_mode,false,true);
  elsif not r.closed then
    update public.run_hearts set closed=true where user_id=uid and run_id=p_run;
    if r.consumed then perform public.refund_heart(); end if;
  end if;
  return '{"ok":true}';
end;
$$;
revoke all on function public.run_heart(uuid,text,text,uuid) from public;
grant execute on function public.run_heart(uuid,text,text,uuid) to authenticated;
