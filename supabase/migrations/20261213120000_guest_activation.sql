-- Keep milestones out of session_views: admin uses its last row as the current screen.
create table public.guest_activation (
  session_id uuid not null,
  day date not null default (now() at time zone 'UTC')::date,
  step text not null check (step in ('visit','eligible','click','board','easy','three','win','loss','signup')),
  occurred_at timestamptz not null default now(),
  primary key (day, session_id, step)
);
alter table public.guest_activation enable row level security;
revoke all on public.guest_activation from public, anon, authenticated;
grant select on public.guest_activation to service_role;

create function public.guest_milestone(p_session_id uuid, p_step text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_step='signup' then
    -- Confirmation may happen on another page. Never count returning account logins.
    if not exists (
      select 1 from auth.users u join public.guest_activation a on a.session_id=p_session_id
      where u.id=auth.uid() and not coalesce(u.is_anonymous,false)
        and u.confirmed_at is not null and a.day=(now() at time zone 'UTC')::date
        and a.step in ('win','loss') and u.created_at >= a.occurred_at
    ) then return; end if;
  end if;
  insert into public.guest_activation(session_id,step) values(p_session_id,p_step)
    on conflict do nothing;
end $$;
grant execute on function public.guest_milestone(uuid,text) to anon,authenticated;

create function public.guest_has_played(p_session_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select 1 from public.session_views where session_id=p_session_id and view like 'game\_%')
    or exists(select 1 from public.guest_game_history where session_id=p_session_id);
$$;
grant execute on function public.guest_has_played(uuid) to anon,authenticated;
