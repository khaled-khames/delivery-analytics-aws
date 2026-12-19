-- Compensations per compensation month (26th -> 25th), app and responsible party,
-- with the appeal funnel and how much was recovered
SELECT
  compensation_period,
  platform,
  responsible_party,
  count(*)                                                         AS cases,
  round(sum(compensation_amount), 2)                               AS compensation_amount,
  sum(CASE WHEN appeal_status IN ('Approved', 'Rejected') THEN 1 ELSE 0 END) AS appealed,
  sum(CASE WHEN appeal_status = 'Approved' THEN 1 ELSE 0 END)      AS approved,
  round(sum(appeal_recovered), 2)                                  AS recovered,
  round(100.0 * sum(appeal_recovered) / sum(compensation_amount), 1) AS recovery_pct
FROM orders
WHERE compensation_amount > 0
GROUP BY 1, 2, 3
ORDER BY 1, 2, 3
