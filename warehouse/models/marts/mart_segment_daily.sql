select
    a.approved_on,
    segment_type,
    segment,
    count(*) as orders,
    count(*) filter (where d.is_late) as late_orders,
    sum(d.days_late) as days_late,
    sum(a.risk) as expected_late,
    sum(a.merchandise_brl) as merchandise_brl
from {{ ref('stg_approvals') }} a
join {{ ref('stg_deliveries') }} d using (order_id)
cross join lateral (values
    ('seller', a.seller_id),
    ('category', a.category),
    ('destination', a.destination)
) as dimensions(segment_type, segment)
group by a.approved_on, segment_type, segment
