-- Customer journey per app per week: where are customers lost?
SELECT
  cast(cast(date_trunc('week', cast(business_date AS date)) AS date) AS varchar) AS week_start,
  platform,
  sum(store_visits)  AS store_visits,
  sum(menu_views)    AS menu_views,
  sum(add_to_cart)   AS add_to_cart,
  sum(checkouts)     AS checkouts,
  sum(orders)        AS orders,
  round(100.0 * sum(menu_views)  / nullif(sum(store_visits), 0), 1) AS visit_to_menu_pct,
  round(100.0 * sum(add_to_cart) / nullif(sum(menu_views), 0), 1)   AS menu_to_cart_pct,
  round(100.0 * sum(checkouts)   / nullif(sum(add_to_cart), 0), 1)  AS cart_to_checkout_pct,
  round(100.0 * sum(orders)      / nullif(sum(store_visits), 0), 2) AS overall_conversion_pct,
  round(100.0 * sum(new_customer_orders) / nullif(sum(orders), 0), 1) AS new_customer_pct
FROM funnel_daily
GROUP BY 1, 2
ORDER BY 1, 2
