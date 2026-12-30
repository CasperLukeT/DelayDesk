-- Keep every source order long enough to explain why it enters or leaves the replay.
WITH lines AS (
    SELECT i.order_id, i.seller_id, i.order_item_id, i.price, i.freight_value,
           p.product_weight_g, t.product_category_name_english AS category,
           ROW_NUMBER() OVER (
               PARTITION BY i.order_id ORDER BY i.price DESC, i.order_item_id
           ) AS value_rank
    FROM order_items i
    LEFT JOIN products p ON p.product_id = i.product_id
    LEFT JOIN categories t ON t.product_category_name = p.product_category_name
),
baskets AS (
    SELECT order_id, MIN(seller_id) AS seller_id, COUNT(DISTINCT seller_id) AS sellers,
           COUNT(*) AS units,
           ROUND(SUM(price), 2) AS merchandise,
           ROUND(SUM(freight_value), 2) AS freight,
           SUM(product_weight_g) AS weight_g,
           MAX(CASE WHEN value_rank = 1 THEN category END) AS category
    FROM lines
    GROUP BY order_id
)
SELECT o.order_id, b.seller_id, b.sellers, COALESCE(b.units, 0) AS units, b.merchandise, b.freight,
       b.weight_g, COALESCE(b.category, 'other') AS category,
       s.seller_state AS origin, c.customer_state AS destination,
       s.seller_zip_code_prefix AS seller_zip,
       c.customer_zip_code_prefix AS buyer_zip,
       o.order_purchase_timestamp AS purchased,
       o.order_approved_at AS approved,
       o.order_delivered_carrier_date AS pickup,
       o.order_estimated_delivery_date AS promised,
       o.order_delivered_customer_date AS delivered,
       -- The first matching reason wins, so exclusions never double-count an order.
       CASE
           WHEN o.order_status <> 'delivered' THEN 'not_delivered'
           WHEN o.order_approved_at IS NULL THEN 'missing_approval'
           WHEN o.order_delivered_customer_date IS NULL THEN 'missing_delivery'
           WHEN o.order_delivered_customer_date < o.order_approved_at THEN 'early_timestamp'
           WHEN DATE(o.order_estimated_delivery_date) < DATE(o.order_approved_at) THEN 'past_deadline'
           WHEN b.order_id IS NULL THEN 'missing_items'
           WHEN b.sellers > 1 THEN 'multiple_sellers'
       END AS excluded
FROM orders o
LEFT JOIN baskets b ON o.order_id = b.order_id
LEFT JOIN customers c ON o.customer_id = c.customer_id
LEFT JOIN sellers s ON b.seller_id = s.seller_id
ORDER BY o.order_approved_at, o.order_id
