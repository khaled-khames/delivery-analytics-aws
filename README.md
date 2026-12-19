# Delivery Apps Analytics on AWS

> 🚧 Work in progress — full documentation coming soon.

Serverless analytics platform for a (fictional) multi-brand restaurant group selling through
Saudi food-delivery apps — HungerStation, Keeta, Jahez, Ninja and The Chefz.

S3 data lake → Glue catalog → Athena SQL → Lambda KPI builder (daily) → dashboard, deployed with AWS SAM.

All data is synthetic, but the problems are real ones from running delivery operations:
delivery-fee tiers, contract renewals, compensations & appeals, POS reconciliation, settlement checks,
store availability, customer funnel and new-customer acquisition.

See [docs/data-dictionary.md](docs/data-dictionary.md).
