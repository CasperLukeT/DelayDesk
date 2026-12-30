select
    a.*,
    row_number() over (
        partition by approved_on order by transit desc, order_id
    ) as transit_rank,
    row_number() over (
        partition by approved_on order by risk desc, order_id
    ) as risk_rank,
    row_number() over (
        partition by approved_on order by promised_on, order_id
    ) as deadline_rank
from {{ ref('stg_approvals') }} a
