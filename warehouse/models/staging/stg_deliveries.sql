select
    a.order_id,
    a.seller_id,
    a.promised_on + o.days_from_promise as delivered_on,
    o.days_from_promise > 0 as is_late,
    greatest(o.days_from_promise, 0) as days_late
from {{ ref('stg_approvals') }} a
join {{ source('replay', 'outcomes') }} o using (order_id)
