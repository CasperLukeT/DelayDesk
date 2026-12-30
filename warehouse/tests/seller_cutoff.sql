select approved_on, seller_id
from {{ ref('mart_seller_history') }}
where last_delivery_on >= approved_on
   or prior_late > prior_deliveries
   or (prior_deliveries = 0) <> (last_delivery_on is null)
