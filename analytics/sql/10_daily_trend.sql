-- Daily totals per brand (for trend charts and anomaly detection)
SELECT
  business_date,
  brand,
  sum(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END)                  AS delivered_orders,
  sum(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END)                  AS cancelled_orders,
  round(sum(net_sales), 2)                                               AS net_sales,
  round(100.0 * avg(CASE WHEN compensation_amount > 0 THEN 1.0 ELSE 0.0 END), 2) AS compensation_rate_pct,
  round(avg(rating), 2)                                                  AS avg_rating
FROM orders
GROUP BY 1, 2
ORDER BY 1, 2
