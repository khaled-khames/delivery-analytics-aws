-- Drink add-on vs delivery tier: how often does a drink push the basket into a higher
-- (more expensive) delivery tier on tier-based apps, and is the drink still worth it?
-- Keeta tiers start at 30 / 45 / 60 / 75 SAR (fees 7, 9, 11, 13, 15; Eastern region starts at 5).
-- HungerStation tiers start at 35 / 45 / 60 / 75 SAR (fees 7, 8, 9, 10, 11). A renewal shifts every
-- tier by the same amount, so the step between two tiers does not change.
WITH t AS (
  SELECT
    o.*,
    CASE WHEN gross_sales < (CASE WHEN platform = 'Keeta' THEN 30 ELSE 35 END) THEN 1
         WHEN gross_sales < 45 THEN 2 WHEN gross_sales < 60 THEN 3 WHEN gross_sales < 75 THEN 4 ELSE 5 END AS tier_with_drink,
    CASE WHEN basket_without_drinks < (CASE WHEN platform = 'Keeta' THEN 30 ELSE 35 END) THEN 1
         WHEN basket_without_drinks < 45 THEN 2 WHEN basket_without_drinks < 60 THEN 3
         WHEN basket_without_drinks < 75 THEN 4 ELSE 5 END                                         AS tier_without_drink
  FROM orders o
  WHERE status = 'delivered' AND delivery_tier NOT IN ('flat', 'included') AND NOT is_event_order
),
steps AS (
  SELECT t.*,
    CASE WHEN platform = 'Keeta' AND city = 'Khobar' THEN 0 ELSE 1 END AS central
  FROM t
),
fee AS (
  SELECT s.*,
    (CASE WHEN platform = 'HungerStation'
          THEN (CASE tier_with_drink WHEN 1 THEN 0 WHEN 2 THEN 1 WHEN 3 THEN 2 WHEN 4 THEN 3 ELSE 4 END)
          ELSE (CASE tier_with_drink WHEN 1 THEN 0 WHEN 2 THEN 2 WHEN 3 THEN 4 WHEN 4 THEN 6 ELSE 8 END)
               + (CASE WHEN central = 0 AND tier_with_drink > 1 THEN 2 ELSE 0 END) END)
  - (CASE WHEN platform = 'HungerStation'
          THEN (CASE tier_without_drink WHEN 1 THEN 0 WHEN 2 THEN 1 WHEN 3 THEN 2 WHEN 4 THEN 3 ELSE 4 END)
          ELSE (CASE tier_without_drink WHEN 1 THEN 0 WHEN 2 THEN 2 WHEN 3 THEN 4 WHEN 4 THEN 6 ELSE 8 END)
               + (CASE WHEN central = 0 AND tier_without_drink > 1 THEN 2 ELSE 0 END) END) AS extra_fee
  FROM steps s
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
