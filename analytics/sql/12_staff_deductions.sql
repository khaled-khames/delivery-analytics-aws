-- Branch-caused compensations charged to staff, per compensation month
SELECT
  compensation_period,
  branch,
  employee_id,
  count(*)                AS cases,
  round(sum(amount), 2)   AS amount
FROM staff_deductions
GROUP BY 1, 2, 3
ORDER BY 1, 2, 5 DESC
