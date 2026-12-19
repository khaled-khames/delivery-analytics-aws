-- Drink add-on vs delivery tier: how often does a drink push the basket into a higher
-- (more expensive) delivery tier on tier-based apps, and what does it cost?
WITH t AS (
  SELECT
    o.*,
    CASE WHEN gross_sales < 35 THEN 1 WHEN gross_sales < 45 THEN 2 WHEN gross_sales < 60 THEN 3
         WHEN gross_sales < 75 THEN 4 ELSE 5 END                              AS tier_with_drink,
    CASE WHEN basket_without_drinks < 35 THEN 1 WHEN basket_without_drinks < 45 THEN 2
         WHEN basket_without_drinks < 60 THEN 3 WHEN basket_without_drinks < 75 THEN 4 ELSE 5 END AS tier_without_drink
  FROM orders o
  WHERE status = 'delivered' AND delivery_tier <> 'flat' AND NOT is_event_order
)
SELECT
  substr(business_date, 1, 7)                                                   AS month,
  platform,
  brand,
  count(*)                                                                      AS orders,
  sum(CASE WHEN has_drink THEN 1 ELSE 0 END)                                    AS orders_with_drink,
  sum(CASE WHEN has_drink AND tier_with_drink > tier_without_drink THEN 1 ELSE 0 END) AS pushed_up_by_drink,
  round(100.0 * sum(CASE WHEN has_drink AND tier_with_drink > tier_without_drink THEN 1 ELSE 0 END)
        / nullif(sum(CASE WHEN has_drink THEN 1 ELSE 0 END), 0), 1)            AS pushed_up_pct_of_drink_orders
FROM t
GROUP BY 1, 2, 3
ORDER BY 1, 2, 3
