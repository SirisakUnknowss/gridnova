-- First recorded board per browser, including guests. Keep history before filtering dates.
-- First-touch attribution for the UTC day, not a count of article views or unique people.
with first_board as (
  select session_id, min(created_at) as started
  from public.session_views
  where view in ('game_daily','game_practice','game_random','game_time_attack',
                 'game_book','game_monthly','game_challenge')
  group by session_id
)
select v.visited_date,
       public.visitor_source(v.utm_source,v.click_id_kind,v.referrer_host,v.app_hint) as source,
       case when v.utm_source = 'gridnova-content' then v.utm_campaign end as article_campaign,
       count(distinct v.session_id) as visiting_browsers,
       count(distinct b.session_id) as first_board_browsers
from public.visitor_sessions v
left join first_board b on b.session_id = v.session_id
  and (b.started at time zone 'UTC')::date = v.visited_date
where v.visited_date >= (now() at time zone 'UTC')::date - 6
group by 1,2,3
order by 1 desc,5 desc,4 desc;
