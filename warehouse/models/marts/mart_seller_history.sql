with active_sellers as (
    select approved_on, seller_id, count(*) as approvals
    from {{ ref('stg_approvals') }}
    group by approved_on, seller_id
)

select
    s.approved_on,
    s.seller_id,
    s.approvals,
    count(d.order_id) as prior_deliveries,
    count(*) filter (where d.is_late) as prior_late,
    max(d.delivered_on) as last_delivery_on
from active_sellers s
left join {{ ref('stg_deliveries') }} d
    on d.seller_id = s.seller_id
    -- At date precision, a same-day arrival could still be in the future.
    and d.delivered_on < s.approved_on
group by s.approved_on, s.seller_id, s.approvals
