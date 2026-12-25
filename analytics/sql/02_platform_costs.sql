-- What each delivery app really costs, as % of NET sales (after discount)
-- Every line the restaurant pays: commission, delivery, subscriber free-delivery share, payment and
-- other fees, fixed per-order fees, ads, VAT the app adds on its fees, restaurant-funded discounts,
-- and compensations net of what appeals recovered.
SELECT
  substr(business_date, 1, 7)                                                   AS month,
  platform,
  count(*)                                                                      AS orders,
  round(sum(gross_sales), 2)                                                    AS gross_sales,
  round(sum(net_sales), 2)                                                      AS net_sales,
  round(100.0 * sum(commission_amount)          / sum(net_sales), 2)            AS commission_pct,
  round(100.0 * sum(delivery_contribution)      / sum(net_sales), 2)            AS delivery_pct,
  round(100.0 * sum(subscriber_delivery_fee)    / sum(net_sales), 2)            AS subscriber_fee_pct,
  round(100.0 * (sum(payment_fee) + sum(other_fees)) / sum(net_sales), 2)       AS payment_other_pct,
  round(100.0 * sum(fixed_fee)                  / sum(net_sales), 2)            AS fixed_fee_pct,
  round(100.0 * sum(marketing_fee)              / sum(net_sales), 2)            AS marketing_pct,
  round(100.0 * sum(vat_on_fees)                / sum(net_sales), 2)            AS vat_on_fees_pct,
  round(100.0 * (sum(compensation_amount) - sum(appeal_recovered)) / sum(net_sales), 2) AS net_compensation_pct,
  round(100.0 * (sum(commission_amount) + sum(delivery_contribution) + sum(subscriber_delivery_fee)
               + sum(payment_fee) + sum(other_fees) + sum(fixed_fee) + sum(marketing_fee) + sum(vat_on_fees)
               + sum(compensation_amount) - sum(appeal_recovered)) / sum(net_sales), 2) AS app_cost_pct,
  round(100.0 * sum(discount_restaurant_funded) / sum(net_sales), 2)            AS restaurant_discount_pct,
  round(100.0 * sum(discount_restaurant_funded) / sum(gross_sales), 2)          AS restaurant_discount_of_gross_pct,
  round(100.0 * sum(restaurant_payout)          / sum(gross_sales), 2)          AS kept_of_gross_pct
FROM orders
WHERE status = 'delivered'
GROUP BY 1, 2
ORDER BY 1, 2
