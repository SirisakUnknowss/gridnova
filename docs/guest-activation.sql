-- Run in the staging SQL Editor. One browser session per UTC date.
with daily as (
  select day,session_id,
    bool_or(step='visit') as guest,
    bool_or(step='eligible') as exposed,
    bool_or(step='click') as clicked,
    bool_or(step='board') as opened,
    bool_or(step='easy') as easy,
    bool_or(step='three') as placed,
    bool_or(step in ('win','loss')) as finished,
    bool_or(step='win') as won,
    bool_or(step='signup') as signed_up
  from public.guest_activation
  where day >= (now() at time zone 'UTC')::date - 29
  group by day,session_id
), sessions as (
  select v.visited_date as day, v.session_id, v.engaged, d.guest, d.exposed, d.clicked,
    d.opened,d.easy,d.placed,d.finished,d.won,d.signed_up,
    exists(select 1 from public.session_views s where s.visited_date=v.visited_date
      and s.session_id=v.session_id and s.view like 'game\_%') as legacy_board
  from public.visitor_sessions v left join daily d
    on d.session_id=v.session_id and d.day=v.visited_date
  where v.visited_date >= (now() at time zone 'UTC')::date - 29
), counts as (
  select day, count(*) as sessions,
    count(*) filter(where legacy_board) as legacy_views,
    count(*) filter(where engaged) as engaged_sessions,
    count(*) filter(where guest) as guest_visits,
    count(*) filter(where guest and opened) as guest_boards,
    count(*) filter(where guest and engaged) as guest_engaged,
    count(*) filter(where guest and exposed) as shown,
    count(*) filter(where guest and exposed and clicked) as clicks,
    count(*) filter(where guest and exposed and clicked and easy) as boards,
    count(*) filter(where guest and exposed and clicked and easy and placed) as three_moves,
    count(*) filter(where guest and exposed and clicked and easy and placed and finished) as finishes,
    count(*) filter(where guest and exposed and clicked and easy and placed and won) as wins,
    count(*) filter(where guest and exposed and clicked and easy and placed and finished and signed_up) as signups
  from sessions group by day
)
select *,
  round(100.0*legacy_views/sessions,2) as legacy_board_pct,
  round(100.0*engaged_sessions/sessions,2) as legacy_engaged_pct,
  round(100.0*guest_boards/nullif(guest_visits,0),2) as guest_board_pct,
  round(100.0*guest_engaged/nullif(guest_visits,0),2) as guest_engaged_pct,
  round(100.0*boards/nullif(shown,0),2) as play_now_board_pct,
  round(100.0*three_moves/nullif(shown,0),2) as play_now_three_pct,
  round(100.0*finishes/nullif(shown,0),2) as finish_pct,
  round(100.0*signups/nullif(shown,0),2) as signup_pct,
  round(100.0*signups/nullif(finishes,0),2) as signup_after_finish_pct
from counts order by day desc;
