select
    order_id,
    seller_id,
    approved_on,
    approved_on + promise_days as promised_on,
    origin,
    destination,
    category,
    merchandise_brl,
    distance_km,
    risk,
    transit
from {{ source('replay', 'approvals') }}
