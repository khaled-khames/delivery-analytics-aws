-- Monthly performance per brand and platform, as DAILY AVERAGES
-- (months have different lengths, so totals alone are misleading)
WITH days AS (
  SELECT substr(business_date, 1, 7) AS month, count(DISTINCT business_date) AS days_in_month
  FROM orders GROUP BY 1
)
SELECT
  substr(o.business_date, 1, 7)                                   AS month,
  o.brand,
  o.platform,
  d.days_in_month,
  count(*)                                                        AS delivered_orders,
  round(sum(o.net_sales), 2)                                      AS net_sales,
  round(count(*) * 1.0 / d.days_in_month, 1)                      AS avg_daily_orders,
  round(sum(o.net_sales) / d.days_in_month, 2)                    AS avg_daily_net_sales,
  round(sum(o.net_sales) / count(*), 2)                           AS avg_order_value,
  round(sum(o.restaurant_payout) / d.days_in_month, 2)            AS avg_daily_payout
FROM orders o
JOIN days d ON d.month = substr(o.business_date, 1, 7)
WHERE o.status = 'delivered'
GROUP BY 1, 2, 3, 4
ORDER BY 1, 2, 3
