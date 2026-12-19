"""
KPI builder Lambda.

Runs every SQL file in ./sql on Amazon Athena (all queries in parallel),
converts the results to JSON and publishes them to the site bucket, where the
dashboard reads them. Triggered daily by EventBridge, or manually.
"""

from __future__ import annotations

import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path

import boto3

athena = boto3.client("athena")
s3 = boto3.client("s3")

DATABASE = os.environ["GLUE_DATABASE"]
WORKGROUP = os.environ["ATHENA_WORKGROUP"]
OUTPUT_BUCKET = os.environ["OUTPUT_BUCKET"]
OUTPUT_PREFIX = os.environ.get("OUTPUT_PREFIX", "data/")
SQL_DIR = Path(__file__).parent / "sql"

NUMERIC = {"tinyint", "smallint", "integer", "bigint", "double", "real", "float", "decimal"}


def _convert(value: str | None, col_type: str):
    if value is None:
        return None
    if col_type in NUMERIC or col_type.startswith("decimal"):
        num = float(value)
        return int(num) if col_type in {"tinyint", "smallint", "integer", "bigint"} else num
    if col_type == "boolean":
        return value == "true"
    return value


def _results(query_id: str) -> list[dict]:
    rows, columns = [], None
    for page in athena.get_paginator("get_query_results").paginate(QueryExecutionId=query_id):
        meta = page["ResultSet"]["ResultSetMetadata"]["ColumnInfo"]
        data = page["ResultSet"]["Rows"]
        if columns is None:
            columns = [(c["Name"], c["Type"]) for c in meta]
            data = data[1:]  # first row of the first page is the header
        for r in data:
            values = [d.get("VarCharValue") for d in r["Data"]]
            rows.append({name: _convert(v, t) for (name, t), v in zip(columns, values)})
    return rows


def handler(event, context):
    started = time.time()
    queries = {}
    for sql_file in sorted(SQL_DIR.glob("*.sql")):
        name = sql_file.stem.split("_", 1)[1]
        qid = athena.start_query_execution(
            QueryString=sql_file.read_text(),
            QueryExecutionContext={"Database": DATABASE},
            WorkGroup=WORKGROUP,
        )["QueryExecutionId"]
        queries[name] = qid

    pending = dict(queries)
    status: dict[str, dict] = {}
    while pending:
        time.sleep(1.5)
        for name, qid in list(pending.items()):
            q = athena.get_query_execution(QueryExecutionId=qid)["QueryExecution"]
            state = q["Status"]["State"]
            if state in ("SUCCEEDED", "FAILED", "CANCELLED"):
                status[name] = {
                    "state": state,
                    "scanned_bytes": q["Statistics"].get("DataScannedInBytes", 0),
                    "error": q["Status"].get("StateChangeReason"),
                }
                pending.pop(name)

    published = {}
    for name, qid in queries.items():
        if status[name]["state"] != "SUCCEEDED":
            continue
        rows = _results(qid)
        s3.put_object(
            Bucket=OUTPUT_BUCKET,
            Key=f"{OUTPUT_PREFIX}{name}.json",
            Body=json.dumps(rows, ensure_ascii=False).encode("utf-8"),
            ContentType="application/json; charset=utf-8",
            CacheControl="max-age=300",
        )
        published[name] = len(rows)

    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "datasets": published,
        "queries": status,
        "total_scanned_mb": round(sum(s["scanned_bytes"] for s in status.values()) / 1e6, 2),
        "duration_sec": round(time.time() - started, 1),
    }
    s3.put_object(Bucket=OUTPUT_BUCKET, Key=f"{OUTPUT_PREFIX}manifest.json",
                  Body=json.dumps(manifest, indent=2).encode("utf-8"), ContentType="application/json")

    failed = {k: v for k, v in status.items() if v["state"] != "SUCCEEDED"}
    if failed:
        raise RuntimeError(f"Some KPI queries failed: {json.dumps(failed)}")
    return manifest
