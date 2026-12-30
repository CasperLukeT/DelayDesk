with daily as (
    select
        approved_on,
        count(*) as orders,
        count(*) filter (where is_late) as late_orders,
        sum(merchandise_brl) as merchandise_brl
    from {{ ref('stg_approvals') }}
    join {{ ref('stg_deliveries') }} using (order_id)
    group by approved_on
)

select d.approved_on, s.segment_type
from daily d
cross join (values ('seller'), ('category'), ('destination')) as s(segment_type)
left join {{ ref('mart_segment_daily') }} m using (approved_on, segment_type)
group by d.approved_on, s.segment_type, d.orders, d.late_orders, d.merchandise_brl
having sum(m.orders) is distinct from d.orders
    or sum(m.late_orders) is distinct from d.late_orders
    or sum(m.merchandise_brl) is distinct from d.merchandise_brl
