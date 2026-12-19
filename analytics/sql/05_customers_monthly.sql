-- New vs returning customers and subscribers, per app per month
SELECT
  substr(business_date, 1, 7)                                            AS month,
  platform,
  count(*)                                                               AS orders,
  count(DISTINCT customer_id)                                            AS active_customers,
  sum(CASE WHEN is_new_customer THEN 1 ELSE 0 END)                       AS new_customers,
  round(100.0 * avg(CASE WHEN is_new_customer THEN 1.0 ELSE 0.0 END), 1) AS new_customer_share_pct,
  round(100.0 * avg(CASE WHEN is_subscriber   THEN 1.0 ELSE 0.0 END), 1) AS subscriber_share_pct,
  round(count(*) * 1.0 / count(DISTINCT customer_id), 2)                 AS orders_per_customer
FROM orders
WHERE status = 'delivered'
GROUP BY 1, 2
ORDER BY 1, 2
