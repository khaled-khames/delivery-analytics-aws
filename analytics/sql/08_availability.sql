-- Store availability per branch per month: offline / busy time and share of open time lost
SELECT
  substr(business_date, 1, 7)                                  AS month,
  branch,
  round(avg(offline_minutes), 1)                               AS avg_offline_min_per_store_day,
  round(avg(busy_minutes), 1)                                  AS avg_busy_min_per_store_day,
  round(100.0 * sum(offline_minutes + busy_minutes) / sum(scheduled_minutes), 2) AS lost_time_pct,
  sum(CASE WHEN reason LIKE '%Closed before declared hours%' THEN 1 ELSE 0 END) AS early_closing_days
FROM store_availability
GROUP BY 1, 2
ORDER BY 1, 2
