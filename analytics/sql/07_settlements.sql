-- Expected vs received payouts per app settlement period, with delays
SELECT
  platform,
  brand,
  period_start,
  period_end,
  expected_payout,
  paid_amount,
  round(expected_payout - paid_amount, 2)                                  AS shortfall,
  expected_payment_date,
  actual_payment_date,
  date_diff('day', cast(expected_payment_date AS date), cast(actual_payment_date AS date)) AS days_late,
  note
FROM settlements
ORDER BY platform, period_start, brand
