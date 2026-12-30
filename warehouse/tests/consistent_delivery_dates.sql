select a.order_id
from {{ ref('stg_approvals') }} a
left join {{ ref('stg_deliveries') }} d using (order_id)
where d.delivered_on is null
   or d.delivered_on < a.approved_on
   or d.is_late <> (d.delivered_on > a.promised_on)
