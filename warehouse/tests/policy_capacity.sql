with daily as (
    select approved_on, count(*) as volume
    from {{ ref('stg_approvals') }}
    group by approved_on
)

select d.approved_on
from daily d
left join {{ ref('mart_daily_policy') }} p using (approved_on)
group by d.approved_on, d.volume
having count(*) <> 50
    or count(distinct capacity) <> 50
    or min(capacity) <> 1
    or max(capacity) <> 50
    or bool_or(eligible <> d.volume or slots_used <> least(capacity, d.volume))
    or bool_or(greatest(flagged_by_deadline, flagged_by_risk, flagged_by_transit) > least(late_orders, slots_used))
