-- Weekly service quality per branch: compensations, ratings, speed, branch-caused cancellations
SELECT
  cast(cast(date_trunc('week', cast(business_date AS date)) AS date) AS varchar)        AS week_start,
  branch,
  count(*)                                                                AS orders,
  round(100.0 * avg(CASE WHEN compensation_amount > 0 THEN 1.0 ELSE 0.0 END), 2) AS compensation_rate_pct,
  round(avg(rating), 2)                                                   AS avg_rating,
  round(avg(prep_time_min), 1)                                            AS avg_prep_min,
  round(100.0 * avg(CASE WHEN late_party = 'Kitchen' THEN 1.0 ELSE 0.0 END), 2) AS kitchen_late_pct,
  sum(CASE WHEN cancel_party = 'Branch' THEN 1 ELSE 0 END)                AS branch_cancellations
FROM orders
GROUP BY 1, 2
ORDER BY 1, 2
