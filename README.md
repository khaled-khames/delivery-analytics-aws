# Delivery Apps Analytics on AWS

Serverless analytics for a (fictional) multi-brand restaurant group selling through the main Saudi
food-delivery apps: HungerStation, Keeta, Jahez, Ninja and The Chefz.

**Live site:** https://d2vwwty13mfswy.cloudfront.net/ (English / العربية)

- **[The findings](https://d2vwwty13mfswy.cloudfront.net/)**: for restaurant operators. What leaked, what it cost, and what to do.
- **[Explore the data](https://d2vwwty13mfswy.cloudfront.net/explore.html)**: every chart behind the findings.
- **[How it’s built](https://d2vwwty13mfswy.cloudfront.net/built.html)**: architecture, decisions, cost and scaling plan.

The data is synthetic, about 121k orders from Jun to Nov 2026. The app terms (commission, delivery tiers, fixed and payment fees, VAT on fees) are calibrated to what Saudi delivery apps actually charge restaurants. The problems in it are real ones from running
delivery-app sales and operations. Commission is not the real cost of an app: on four of the five apps the full bill is more than twice the commission. A cheap drink can push an order
into a more expensive delivery tier. A "lower commission" renewal can be paid back through delivery fees.
Orders can miss the POS, and a price change can be applied on the app but never in the POS. Settlements can
arrive late or short, a branch can quietly start closing early, and one kitchen's quality can slip for two
weeks.

## Architecture

```mermaid
flowchart LR
  G[Python data generator] -->|Parquet, Hive partitions| S3[(S3 data lake)]
  S3 --> GL[Glue Data Catalog<br/>partition projection]
  GL --> AT[Athena workgroup<br/>1 GB scan cap]
  EB[EventBridge<br/>daily 06:00 Riyadh] --> L[Lambda KPI builder]
  L -->|13 SQL models in parallel| AT
  L -->|JSON datasets| SB[(S3 site bucket<br/>private)]
  SB -->|Origin Access Control| CF[CloudFront]
  CF --> U[Dashboard]
```

| Layer | Service | Why |
|---|---|---|
| Storage | S3, Parquet partitioned by `year/month` | Cheap and columnar. Athena reads only the columns and months it needs. |
| Catalog | Glue tables with **partition projection** | No crawlers or `MSCK REPAIR`; new months are queryable as soon as they land. |
| Query | Athena workgroup with a 1 GB per-query cutoff | Pay per scan. The full refresh scans about **26 MB**. |
| Compute | Lambda (Python) on an EventBridge schedule | Runs all 13 SQL models in parallel and publishes small JSON files. |
| Delivery | S3 (private) + CloudFront with OAC | The bucket is never public. KPI JSON is not cached; static files are. |
| IaC | One AWS SAM template | `infra/build_template.py` builds it from the real Parquet schemas, so Glue never drifts from the data. |

Rough cost at this size: a few cents a month. Most of it is S3 storage.

## What the analysis covers

| Question | SQL | What the data shows |
|---|---|---|
| What does each app really cost? | `02_platform_costs` | Commission, delivery, subscribers' free delivery, fixed per-order fees, payment and other fees, ads, VAT on fees and compensations, as % of net sales **after** discount. In November commission is 12–23%, the full bill 27–51%. Restaurant-funded discounts are reported separately. |
| Was the Keeta renewal a good deal? | `02_platform_costs`, `13_findings` | Commission went from 21% to 19% with the 5 SAR minimum kept, but every delivery tier went up by 1 SAR (3 SAR in the Eastern region). The new contract costs more than the old one. |
| Same app, two deals | `13_findings` | On Jahez the pizza brand pays an all-in 27% that covers delivery; the other brands pay 17% + 12 SAR per order, which costs far more at their order size at their order size. |
| Is the drink add-on worth it? | `09_delivery_tiers` | About a quarter of Keeta drink orders cross a tier threshold because of the drink. The dashboard simulator finds the break-even drink price. |
| Monthly performance | `01_monthly_overview` | Months are compared on **daily averages**, never raw totals. |
| Compensations and appeals | `03_compensations`, `12_staff_deductions` | Who is responsible (branch / platform / rider), what was appealed and recovered, and what was recharged to staff. Periods run from the 26th to the 25th, like the apps' statements. |
| Branch quality | `11_branch_quality_weekly` | Rawdah's compensation rate jumps from about 3.6% to about 15% for two weeks in October, and ratings fall. |
| Funnel and new customers | `04_funnel_weekly`, `05_customers_monthly` | HungerStation's cart-to-checkout rate drops for two weeks in November, and Jahez's new-customer share falls from 25% to 9%. |
| Store availability | `08_availability` | Malqa starts closing early in November: offline time goes from about 7 to about 67 minutes a day. |
| POS reconciliation | `06_pos_reconciliation` | An integration outage leaves orders missing in the POS, and a price change made on HungerStation never reached the POS. |
| Settlements | `07_settlements` | Jahez pays 12 days late, and The Chefz has an unexplained deduction of 2,349.63 SAR. |
| The money behind each finding | `13_findings` | Lost sales, extra compensations, unappealed cases and short payments, about SAR 68k in six months. |

See [docs/data-dictionary.md](docs/data-dictionary.md) for every table and column. The scenario checks are in
[docs/validation_output.txt](docs/validation_output.txt).

## Run it

### In AWS (one command, from CloudShell)

```bash
git clone https://github.com/khaled-khames/delivery-analytics-aws
cd delivery-analytics-aws
bash scripts/deploy.sh          # about 6 minutes on the first run (CloudFront)
```

The script generates the data, builds the SAM template from the Parquet schemas, deploys the stack, uploads the
lake, runs the KPI Lambda once, publishes the dashboard and prints its URL.
To remove everything, empty the three buckets and run `sam delete --stack-name delivery-analytics`.

### Locally (no AWS account)

```bash
pip install -r requirements.txt
python data-generator/generate.py --out data
python data-generator/validate.py          # prints the signal of every scenario
python analytics/run_local.py              # the same SQL on DuckDB -> analytics/output/*.json
mkdir -p dashboard/data && cp analytics/output/*.json dashboard/data/
python -m http.server -d dashboard 8000    # http://localhost:8000
```

## Repository layout

```
data-generator/   business model (config.py), generator, scenario validation
analytics/sql/    13 SQL models (run unchanged on Athena and DuckDB)
lambda/           KPI builder (Athena -> JSON)
infra/            SAM template + the script that generates it
dashboard/        three static bilingual pages: findings, explore, how it's built (no build step)
scripts/          one-command deploy
```

---

### بالعربية

منصة تحليلات بلا خوادم على AWS لمجموعة مطاعم افتراضية تبيع عبر تطبيقات التوصيل في السعودية. البيانات مُولَّدة،
لكن السيناريوهات مأخوذة من مشكلات حقيقية في إدارة مبيعات التوصيل وتشغيله: التكلفة الفعلية لكل تطبيق، وشرائح التوصيل،
وتجديد العقود، والتعويضات والاعتراضات، ومطابقة نظام الكاشير، والتحقق من التسويات. تتوفر لوحة المؤشرات بالعربية
والإنجليزية.

---

Built by **Khaled Khames**. All figures are synthetic; brands, branches and people are fictional.
