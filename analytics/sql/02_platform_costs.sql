-- Cost of each delivery app as % of NET sales (after discount)
SELECT
  substr(business_date, 1, 7)                                              AS month,
  platform,
  round(sum(net_sales), 2)                                                 AS net_sales,
  round(100.0 * sum(commission_amount)          / sum(net_sales), 2)       AS commission_pct,
  round(100.0 * sum(delivery_contribution)      / sum(net_sales), 2)       AS delivery_pct,
  round(100.0 * sum(subscriber_delivery_fee)    / sum(net_sales), 2)       AS subscriber_fee_pct,
  round(100.0 * sum(discount_restaurant_funded) / sum(net_sales), 2)       AS restaurant_discount_pct,
  round(100.0 * (sum(compensation_amount) - sum(appeal_recovered)) / sum(net_sales), 2) AS net_compensation_pct,
  round(100.0 * (sum(commission_amount) + sum(delivery_contribution) + sum(subscriber_delivery_fee)
               + sum(discount_restaurant_funded) + sum(compensation_amount) - sum(appeal_recovered))
               / sum(net_sales), 2)                                        AS total_cost_pct
FROM orders
WHERE status = 'delivered'
GROUP BY 1, 2
ORDER BY 1, 2
