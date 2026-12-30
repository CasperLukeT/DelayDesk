with monitor as (
    select * from {{ ref('mart_forecast_monitor') }}
),

states as (
    select
        checked_on,
        sum(due) as due,
        sum(forecast) as forecast,
        sum(missed) as missed,
        sum(still_open) as still_open,
        sum(due_today) as due_today
    from monitor
    where area <> 'BR'
    group by checked_on
),

country as (
    select * from monitor where area = 'BR'
)

select checked_on
from states s
full join country b using (checked_on)
where (s.due, s.forecast, s.missed, s.still_open, s.due_today)
   is distinct from (b.due, b.forecast, b.missed, b.still_open, b.due_today)

union all

select checked_on
from monitor
group by checked_on, area
having count(*) <> 1
    or bool_or(still_open > missed or missed > due or forecast > due)
