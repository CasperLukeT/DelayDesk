with ranked as (
    select
        q.approved_on,
        q.transit_rank,
        q.risk_rank,
        q.deadline_rank,
        q.risk,
        d.is_late
    from {{ ref('fct_dispatch') }} q
    join {{ ref('stg_deliveries') }} d using (order_id)
)

select
    approved_on,
    capacity,
    count(*) as eligible,
    least(capacity, count(*)) as slots_used,
    count(*) filter (where is_late) as late_orders,
    count(*) filter (where transit_rank <= capacity and is_late) as flagged_by_transit,
    sum(risk) filter (where transit_rank <= capacity) as forecast_transit_queue,
    count(*) filter (where risk_rank <= capacity and is_late) as flagged_by_risk,
    count(*) filter (where deadline_rank <= capacity and is_late) as flagged_by_deadline,
    sum(risk) filter (where risk_rank <= capacity) as forecast_risk_queue,
    sum(risk) filter (where deadline_rank <= capacity) as forecast_deadline_queue
from ranked
cross join generate_series(1, 50) as limits(capacity)
group by approved_on, capacity
