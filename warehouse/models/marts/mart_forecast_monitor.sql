with replay as (
    select min(approved_on) as first_day, max(approved_on) as last_day
    from {{ ref('stg_approvals') }}
),

mornings as (
    select first_day + day_number as checked_on
    from replay
    cross join lateral generate_series(7, last_day - first_day) as calendar(day_number)
),

destinations as (
    select distinct destination from {{ ref('stg_approvals') }}
),

visible as (
    select
        m.checked_on,
        s.destination,
        a.promised_on,
        a.risk,
        d.delivered_on
    from mornings m
    cross join destinations s
    left join {{ ref('stg_approvals') }} a
        on a.destination = s.destination
        and a.approved_on < m.checked_on
        and a.promised_on between m.checked_on - 7 and m.checked_on
    left join {{ ref('stg_deliveries') }} d
        on d.order_id = a.order_id
        -- A scan on the morning of the check may still be hours away.
        and d.delivered_on < m.checked_on
),

windows as (
    select
        checked_on,
        coalesce(destination, 'BR') as area,
        count(*) filter (where promised_on < checked_on) as due,
        coalesce(sum(risk) filter (where promised_on < checked_on), 0) as forecast,
        count(*) filter (
            where promised_on < checked_on
              and (delivered_on is null or delivered_on > promised_on)
        ) as missed,
        count(*) filter (where promised_on < checked_on and delivered_on is null) as still_open,
        count(*) filter (where promised_on = checked_on and delivered_on is null) as due_today
    from visible
    group by grouping sets ((checked_on, destination), (checked_on))
)

select
    *,
    due >= 100 and missed >= forecast + 10 and missed >= 1.5 * forecast as needs_review
from windows
