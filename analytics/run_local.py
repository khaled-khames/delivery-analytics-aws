"""
Run the KPI SQL locally with DuckDB against the generated Parquet files.

The same .sql files run unchanged on Amazon Athena in the cloud deployment,
so this is a fast way to develop and test queries without AWS.

Usage:
    python analytics/run_local.py            # writes analytics/output/*.json
"""

from __future__ import annotations

import json
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
SQL_DIR = ROOT / "analytics" / "sql"
OUT = ROOT / "analytics" / "output"

FACTS = ["orders", "order_items", "funnel_daily", "store_availability", "pos_orders"]
SINGLE = ["settlements", "staff_deductions"]


def connect() -> duckdb.DuckDBPyConnection:
    con = duckdb.connect()
    for t in FACTS:
        con.execute(f"""CREATE VIEW {t} AS SELECT * EXCLUDE (year, month)
                        FROM read_parquet('{DATA}/{t}/*/*/*.parquet', hive_partitioning = true)""")
    for t in SINGLE:
        con.execute(f"CREATE VIEW {t} AS SELECT * FROM read_parquet('{DATA}/{t}/*.parquet')")
    return con


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    con = connect()
    for sql_file in sorted(SQL_DIR.glob("*.sql")):
        df = con.execute(sql_file.read_text()).df()
        name = sql_file.stem.split("_", 1)[1]
        (OUT / f"{name}.json").write_text(df.to_json(orient="records", force_ascii=False))
        print(f"{sql_file.name:32s} {len(df):>6} rows")


if __name__ == "__main__":
    main()
