-- Apps vs POS: orders missing from the POS and amount mismatches, per day/branch/app
SELECT
  o.business_date,
  o.branch,
  o.platform,
  count(*)                                                            AS app_orders,
  sum(CASE WHEN p.pos_ref IS NULL THEN 1 ELSE 0 END)                  AS missing_in_pos,
  round(sum(CASE WHEN p.pos_ref IS NULL THEN o.gross_sales ELSE 0 END), 2) AS missing_value,
  sum(CASE WHEN p.pos_ref IS NOT NULL AND abs(o.gross_sales - p.pos_gross_total) > 0.01 THEN 1 ELSE 0 END) AS amount_mismatches,
  round(sum(CASE WHEN p.pos_ref IS NOT NULL THEN o.gross_sales - p.pos_gross_total ELSE 0 END), 2) AS amount_difference
FROM orders o
LEFT JOIN pos_orders p ON p.platform_order_no = o.platform_order_no
WHERE o.status = 'delivered'
GROUP BY 1, 2, 3
HAVING sum(CASE WHEN p.pos_ref IS NULL THEN 1 ELSE 0 END) > 0
    OR sum(CASE WHEN p.pos_ref IS NOT NULL AND abs(o.gross_sales - p.pos_gross_total) > 0.01 THEN 1 ELSE 0 END) > 0
ORDER BY 1, 2, 3
