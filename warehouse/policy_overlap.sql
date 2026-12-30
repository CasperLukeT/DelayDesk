with decisions as (
    select
        to_char(q.approved_on, 'YYYY-MM') as approval_month,
        case when q.destination = 'SP' then 'SP' else 'Other' end as area,
        q.risk_rank <= p.capacity as by_risk,
        q.deadline_rank <= p.capacity as by_deadline
    from delaydesk.fct_dispatch q
    join delaydesk.stg_deliveries d using (order_id)
    cross join (values (20)) as p(capacity)
    where d.is_late
)
select
    coalesce(approval_month, 'All') as period,
    coalesce(area, 'BR') as destination,
    count(*) as late_orders,
    count(*) filter (where by_risk and not by_deadline) as risk_only,
    count(*) filter (where by_risk and by_deadline) as both_rules,
    count(*) filter (where by_deadline and not by_risk) as deadline_only,
    count(*) filter (where not by_deadline and not by_risk) as missed_by_both,
    count(*) filter (where by_risk) as flagged_by_risk,
    count(*) filter (where by_deadline) as flagged_by_deadline
from decisions
group by cube (approval_month, area)
order by approval_month nulls first, area nulls first;
