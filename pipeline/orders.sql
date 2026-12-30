-- Keep a single dispatch decision per order. A split shipment would
-- need a separate intervention policy for each seller.
WITH lines AS (
    SELECT i.order_id, i.seller_id, i.order_item_id, i.price, i.freight_value,
           p.product_weight_g, t.product_category_name_english AS category,
           ROW_NUMBER() OVER (
               PARTITION BY i.order_id ORDER BY i.price DESC, i.order_item_id
           ) AS value_rank
    FROM order_items i
    JOIN products p ON p.product_id = i.product_id
    LEFT JOIN categories t ON t.product_category_name = p.product_category_name
),
baskets AS (
    SELECT order_id, MIN(seller_id) AS seller_id, COUNT(*) AS units,
           ROUND(SUM(price), 2) AS merchandise,
           ROUND(SUM(freight_value), 2) AS freight,
           SUM(product_weight_g) AS weight_g,
           MAX(CASE WHEN value_rank = 1 THEN category END) AS category
    FROM lines
    GROUP BY order_id
    HAVING COUNT(DISTINCT seller_id) = 1
)
SELECT o.order_id, b.seller_id, b.units, b.merchandise, b.freight,
       b.weight_g, COALESCE(b.category, 'other') AS category,
       s.seller_state AS origin, c.customer_state AS destination,
       s.seller_zip_code_prefix AS seller_zip,
       c.customer_zip_code_prefix AS buyer_zip,
       o.order_purchase_timestamp AS purchased,
       o.order_approved_at AS approved,
       o.order_estimated_delivery_date AS promised,
       o.order_delivered_customer_date AS delivered
FROM orders o
JOIN baskets b ON o.order_id = b.order_id
JOIN customers c ON o.customer_id = c.customer_id
JOIN sellers s ON b.seller_id = s.seller_id
WHERE o.order_status = 'delivered'
  AND o.order_approved_at IS NOT NULL
  AND o.order_delivered_customer_date >= o.order_approved_at
  AND DATE(o.order_estimated_delivery_date) >= DATE(o.order_approved_at)
ORDER BY o.order_approved_at, o.order_id
