-- Drink add-on vs delivery tier: how often does a drink push the basket into a higher
-- (more expensive) delivery tier on tier-based apps, and is the drink still worth it?
-- Tier steps are the same in every region and contract (+2, +1, +1, +1 SAR), only the base differs.
WITH t AS (
  SELECT
    o.*,
    CASE WHEN gross_sales < 35 THEN 1 WHEN gross_sales < 45 THEN 2 WHEN gross_sales < 60 THEN 3
         WHEN gross_sales < 75 THEN 4 ELSE 5 END                              AS tier_with_drink,
    CASE WHEN basket_without_drinks < 35 THEN 1 WHEN basket_without_drinks < 45 THEN 2
         WHEN basket_without_drinks < 60 THEN 3 WHEN basket_without_drinks < 75 THEN 4 ELSE 5 END AS tier_without_drink
  FROM orders o
  WHERE status = 'delivered' AND delivery_tier <> 'flat' AND NOT is_event_order
),
fee AS (
  SELECT t.*,
    (CASE tier_with_drink    WHEN 1 THEN 0 WHEN 2 THEN 2 WHEN 3 THEN 3 WHEN 4 THEN 4 ELSE 5 END)
  - (CASE tier_without_drink WHEN 1 THEN 0 WHEN 2 THEN 2 WHEN 3 THEN 3 WHEN 4 THEN 4 ELSE 5 END) AS extra_fee
  FROM t
),
drinks AS (
  SELECT order_id,
         sum(quantity * unit_app_price) AS drink_revenue,
         sum(quantity * unit_food_cost) AS drink_cost
  FROM order_items
  WHERE item_type = 'drink'
  GROUP BY 1
)
SELECT
  substr(f.business_date, 1, 7)                                                 AS month,
  f.platform,
  f.brand,
  count(*)                                                                      AS orders,
  sum(CASE WHEN f.has_drink THEN 1 ELSE 0 END)                                  AS orders_with_drink,
  sum(CASE WHEN f.has_drink AND f.extra_fee > 0 THEN 1 ELSE 0 END)              AS pushed_up_by_drink,
  round(100.0 * sum(CASE WHEN f.has_drink AND f.extra_fee > 0 THEN 1 ELSE 0 END)
        / nullif(sum(CASE WHEN f.has_drink THEN 1 ELSE 0 END), 0), 1)          AS pushed_up_pct_of_drink_orders,
  round(sum(CASE WHEN f.extra_fee > 0 THEN f.extra_fee ELSE 0 END), 2)          AS extra_delivery_cost,
  round(sum(CASE WHEN f.extra_fee > 0 THEN d.drink_revenue ELSE 0 END), 2)      AS pushed_drink_revenue,
  round(sum(CASE WHEN f.extra_fee > 0 THEN d.drink_cost ELSE 0 END), 2)         AS pushed_drink_cost,
  round(avg(CASE WHEN f.extra_fee > 0 THEN f.commission_rate END), 4)           AS pushed_avg_commission_rate
FROM fee f
LEFT JOIN drinks d ON d.order_id = f.order_id
GROUP BY 1, 2, 3
ORDER BY 1, 2, 3
