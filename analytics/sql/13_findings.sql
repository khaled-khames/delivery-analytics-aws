-- Money behind each finding, in one long table: (finding, metric, value).
-- Portable SQL: runs unchanged on Athena (Trino) and DuckDB.
WITH
d AS (SELECT * FROM orders WHERE status = 'delivered' AND NOT is_event_order),

-- 1) Keeta renewal on 1 Nov: commission 21% -> 19% (5 SAR minimum kept), every delivery tier +1 SAR (+3 in the Eastern region)
keeta AS (
  SELECT
    sum(greatest(net_sales * 0.21, 5.0) - commission_amount)        AS commission_saved,
    sum(CASE WHEN city = 'Khobar' THEN 3 ELSE 1 END)                AS extra_delivery,
    sum(CASE WHEN city = 'Khobar' THEN greatest(net_sales * 0.21, 5.0) - commission_amount ELSE 0 END)
      - sum(CASE WHEN city = 'Khobar' THEN 3 ELSE 0 END)            AS eastern_net,
    sum(net_sales)                                                  AS keeta_sales
  FROM d WHERE platform = 'Keeta' AND business_date >= '2026-11-01'
),

-- 1b) Same app, two deals: Jahez all-in 27% (pizza brand) vs 17% + 12 SAR delivery (other brands)
jahez_deal AS (
  SELECT
    100.0 * sum(CASE WHEN brand = 'Crust & Co.' THEN commission_amount + delivery_contribution + payment_fee + vat_on_fees END)
          / sum(CASE WHEN brand = 'Crust & Co.' THEN net_sales END)                                    AS allin_pct,
    100.0 * sum(CASE WHEN brand <> 'Crust & Co.' THEN commission_amount + delivery_contribution + payment_fee + vat_on_fees END)
          / sum(CASE WHEN brand <> 'Crust & Co.' THEN net_sales END)                                   AS split_pct,
    avg(CASE WHEN brand <> 'Crust & Co.' THEN net_sales END)                                           AS split_aov
  FROM d WHERE platform = 'Jahez' AND business_date >= '2026-11-01'
),

-- 2) Malqa closes ~1 hour early from 1 Oct: late-night (23:00-02:59) orders disappear
malqa_base AS (
  SELECT
    sum(CASE WHEN substr(created_at, 12, 2) IN ('23','00','01','02') THEN 1 ELSE 0 END) * 1.0 / count(*) AS late_share,
    avg(CASE WHEN substr(created_at, 12, 2) IN ('23','00','01','02') THEN net_sales END)               AS late_aov
  FROM d WHERE branch = 'Malqa' AND business_date < '2026-10-01'
),
malqa_after AS (
  SELECT
    count(DISTINCT business_date)                                                                       AS days,
    sum(CASE WHEN substr(created_at, 12, 2) IN ('23','00','01','02') THEN 1 ELSE 0 END)                AS late_orders,
    sum(CASE WHEN substr(created_at, 12, 2) IN ('23','00','01','02') THEN 0 ELSE 1 END)                AS other_orders,
    sum(CASE WHEN substr(created_at, 12, 2) IN ('23','00','01','02') THEN 1 ELSE 0 END) * 1.0 / count(*) AS late_share
  FROM d WHERE branch = 'Malqa' AND business_date >= '2026-10-01'
),
malqa AS (
  SELECT a.days, b.late_share AS share_before, a.late_share AS share_after,
         a.other_orders * b.late_share / (1 - b.late_share) - a.late_orders AS lost_orders,
         (a.other_orders * b.late_share / (1 - b.late_share) - a.late_orders) * b.late_aov AS lost_sales
  FROM malqa_after a CROSS JOIN malqa_base b
),

-- 3) Rawdah kitchen quality dip, 5-19 Oct
rawdah_p AS (
  SELECT
    CASE WHEN business_date BETWEEN '2026-10-05' AND '2026-10-19' THEN 'incident' ELSE 'base' END AS p,
    count(DISTINCT business_date)                                       AS days,
    count(*)                                                            AS n,
    sum(CASE WHEN compensation_amount > 0 THEN 1 ELSE 0 END) * 1.0 / count(*) AS comp_rate,
    sum(compensation_amount)                                            AS comp,
    avg(compensation_amount)                                            AS comp_per_order,
    avg(rating)                                                         AS rating
  FROM d WHERE branch = 'Rawdah' AND business_date BETWEEN '2026-08-01' AND '2026-11-30'
  GROUP BY 1
),
rawdah AS (
  SELECT i.days, i.comp_rate AS rate_incident, b.comp_rate AS rate_base,
         i.comp - i.n * b.comp_per_order AS excess_comp, i.rating AS rating_incident, b.rating AS rating_base
  FROM rawdah_p i CROSS JOIN rawdah_p b WHERE i.p = 'incident' AND b.p = 'base'
),

-- 4) HungerStation checkout conversion drop (two weeks in November)
hs_f AS (
  SELECT
    CASE WHEN business_date BETWEEN '2026-11-02' AND '2026-11-15' THEN 'drop'
         WHEN business_date BETWEEN '2026-10-01' AND '2026-10-31' THEN 'base' END AS p,
    sum(add_to_cart) AS carts, sum(checkouts) AS checkouts
  FROM funnel_daily WHERE platform = 'HungerStation'
  GROUP BY 1
),
hs_aov AS (SELECT avg(net_sales) AS aov FROM d WHERE platform = 'HungerStation' AND business_date >= '2026-11-01'),
hs AS (
  SELECT x.checkouts * 1.0 / x.carts AS conv_drop, b.checkouts * 1.0 / b.carts AS conv_base,
         x.carts * (b.checkouts * 1.0 / b.carts) - x.checkouts AS lost_orders,
         (x.carts * (b.checkouts * 1.0 / b.carts) - x.checkouts) * a.aov AS lost_sales
  FROM hs_f x CROSS JOIN hs_f b CROSS JOIN hs_aov a WHERE x.p = 'drop' AND b.p = 'base'
),

-- 5) POS: orders never received + prices that differ from the app
pos_match AS (
  SELECT o.order_id, o.gross_sales, p.pos_gross_total
  FROM d o LEFT JOIN pos_orders p ON p.platform_order_no = o.platform_order_no
),
pos AS (
  SELECT
    sum(CASE WHEN pos_gross_total IS NULL THEN 1 ELSE 0 END)                                   AS missing_orders,
    sum(CASE WHEN pos_gross_total IS NULL THEN gross_sales ELSE 0 END)                         AS missing_value,
    sum(CASE WHEN pos_gross_total IS NOT NULL AND abs(gross_sales - pos_gross_total) > 0.5 THEN 1 ELSE 0 END) AS mismatched_orders,
    sum(CASE WHEN pos_gross_total IS NOT NULL THEN gross_sales - pos_gross_total ELSE 0 END)   AS price_gap
  FROM pos_match
),

-- 6) Settlements: short payments and late payments
settle_rows AS (
  SELECT expected_payout - paid_amount AS shortfall, paid_amount,
         date_diff('day', cast(expected_payment_date AS date), cast(actual_payment_date AS date)) AS days_late
  FROM settlements
),
settle AS (
  SELECT
    sum(CASE WHEN shortfall > 5 THEN shortfall ELSE 0 END)                AS short_paid,
    sum(CASE WHEN days_late > 0 THEN paid_amount ELSE 0 END)              AS paid_late_amount,
    max(days_late)                                                        AS max_days_late
  FROM settle_rows
),

-- 7) Compensations the restaurant was not responsible for, never appealed
appeals AS (
  SELECT
    sum(CASE WHEN responsible_party <> 'Branch' AND appeal_status = 'Not submitted' THEN 1 ELSE 0 END)                   AS unappealed_cases,
    sum(CASE WHEN responsible_party <> 'Branch' AND appeal_status = 'Not submitted' THEN compensation_amount ELSE 0 END) AS unappealed_amount,
    sum(CASE WHEN responsible_party <> 'Branch' AND appeal_status = 'Approved' THEN 1 ELSE 0 END) * 1.0
      / nullif(sum(CASE WHEN responsible_party <> 'Branch' AND appeal_status IN ('Approved', 'Rejected') THEN 1 ELSE 0 END), 0) AS win_rate,
    sum(CASE WHEN responsible_party <> 'Branch' THEN appeal_recovered ELSE 0 END) * 1.0
      / nullif(sum(CASE WHEN responsible_party <> 'Branch' AND appeal_status = 'Approved' THEN compensation_amount ELSE 0 END), 0) AS recovery_ratio
  FROM orders WHERE compensation_amount > 0
),

-- 8) Jahez is no longer bringing new customers
jahez AS (
  SELECT
    sum(CASE WHEN business_date <  '2026-07-01' AND is_new_customer THEN 1 ELSE 0 END) * 1.0
      / nullif(sum(CASE WHEN business_date <  '2026-07-01' THEN 1 ELSE 0 END), 0) AS share_first,
    sum(CASE WHEN business_date >= '2026-11-01' AND is_new_customer THEN 1 ELSE 0 END) * 1.0
      / nullif(sum(CASE WHEN business_date >= '2026-11-01' THEN 1 ELSE 0 END), 0) AS share_last
  FROM d WHERE platform = 'Jahez'
)

SELECT 'jahez_deals' AS finding, 'allin_pct' AS metric, round(allin_pct, 2) AS value FROM jahez_deal
UNION ALL SELECT 'jahez_deals', 'split_pct', round(split_pct, 2) FROM jahez_deal
UNION ALL SELECT 'jahez_deals', 'split_aov', round(split_aov, 2) FROM jahez_deal
UNION ALL SELECT 'keeta_renewal', 'commission_saved', round(commission_saved, 2) AS value FROM keeta
UNION ALL SELECT 'keeta_renewal', 'extra_delivery',   round(extra_delivery, 2) FROM keeta
UNION ALL SELECT 'keeta_renewal', 'net_saving',       round(commission_saved - extra_delivery, 2) FROM keeta
UNION ALL SELECT 'keeta_renewal', 'eastern_net',      round(eastern_net, 2) FROM keeta
UNION ALL SELECT 'keeta_renewal', 'keeta_sales',      round(keeta_sales, 2) FROM keeta
UNION ALL SELECT 'early_closing', 'days',             days FROM malqa
UNION ALL SELECT 'early_closing', 'share_before',     round(share_before * 100, 1) FROM malqa
UNION ALL SELECT 'early_closing', 'share_after',      round(share_after * 100, 1) FROM malqa
UNION ALL SELECT 'early_closing', 'lost_orders',      round(lost_orders, 0) FROM malqa
UNION ALL SELECT 'early_closing', 'lost_sales',       round(lost_sales, 2) FROM malqa
UNION ALL SELECT 'quality_dip',   'days',             days FROM rawdah
UNION ALL SELECT 'quality_dip',   'rate_incident',    round(rate_incident * 100, 1) FROM rawdah
UNION ALL SELECT 'quality_dip',   'rate_base',        round(rate_base * 100, 1) FROM rawdah
UNION ALL SELECT 'quality_dip',   'excess_comp',      round(excess_comp, 2) FROM rawdah
UNION ALL SELECT 'quality_dip',   'rating_incident',  round(rating_incident, 2) FROM rawdah
UNION ALL SELECT 'quality_dip',   'rating_base',      round(rating_base, 2) FROM rawdah
UNION ALL SELECT 'checkout_drop', 'conv_drop',        round(conv_drop * 100, 1) FROM hs
UNION ALL SELECT 'checkout_drop', 'conv_base',        round(conv_base * 100, 1) FROM hs
UNION ALL SELECT 'checkout_drop', 'lost_orders',      round(lost_orders, 0) FROM hs
UNION ALL SELECT 'checkout_drop', 'lost_sales',       round(lost_sales, 2) FROM hs
UNION ALL SELECT 'pos',           'missing_orders',   missing_orders FROM pos
UNION ALL SELECT 'pos',           'missing_value',    round(missing_value, 2) FROM pos
UNION ALL SELECT 'pos',           'mismatched_orders', mismatched_orders FROM pos
UNION ALL SELECT 'pos',           'price_gap',        round(price_gap, 2) FROM pos
UNION ALL SELECT 'settlements',   'short_paid',       round(short_paid, 2) FROM settle
UNION ALL SELECT 'settlements',   'paid_late_amount', round(paid_late_amount, 2) FROM settle
UNION ALL SELECT 'settlements',   'max_days_late',    max_days_late FROM settle
UNION ALL SELECT 'appeals',       'unappealed_cases', unappealed_cases FROM appeals
UNION ALL SELECT 'appeals',       'unappealed_amount', round(unappealed_amount, 2) FROM appeals
UNION ALL SELECT 'appeals',       'win_rate',         round(win_rate * 100, 1) FROM appeals
UNION ALL SELECT 'appeals',       'recovery_ratio',   round(recovery_ratio * 100, 1) FROM appeals
UNION ALL SELECT 'new_customers', 'share_first',      round(share_first * 100, 1) FROM jahez
UNION ALL SELECT 'new_customers', 'share_last',       round(share_last * 100, 1) FROM jahez
