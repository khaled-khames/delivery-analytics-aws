#!/usr/bin/env bash
# One-command deployment. Designed to run in AWS CloudShell (AWS CLI + SAM CLI preinstalled).
#   git clone https://github.com/<you>/delivery-analytics-aws && cd delivery-analytics-aws && bash scripts/deploy.sh
set -euo pipefail
STACK=${STACK:-delivery-analytics}
cd "$(dirname "$0")/.."

echo "==> 1/6 Python dependencies (isolated venv; CloudShell's home is only 1 GB)"
VENV=${VENV:-/tmp/delivery-analytics-venv}
[ -x "$VENV/bin/python" ] || python3 -m venv "$VENV"
"$VENV/bin/python" -m pip install -q --upgrade pip
grep -v duckdb requirements.txt | "$VENV/bin/python" -m pip install -q -r /dev/stdin
PY="$VENV/bin/python"

echo "==> 2/6 Generating synthetic data"
"$PY" data-generator/generate.py --out data

echo "==> 3/6 Building the SAM template from the Parquet schemas"
"$PY" infra/build_template.py
rm -rf lambda/kpi_builder/sql && cp -r analytics/sql lambda/kpi_builder/sql

echo "==> 4/6 Deploying the stack ($STACK)"
command -v sam >/dev/null || { "$PY" -m pip install -q aws-sam-cli; export PATH="$VENV/bin:$PATH"; }
sam build -t infra/template.yaml --build-dir .aws-sam/build
sam deploy --template-file .aws-sam/build/template.yaml --stack-name "$STACK" --resolve-s3 \
  --capabilities CAPABILITY_IAM --no-confirm-changeset --no-fail-on-empty-changeset

out() { aws cloudformation describe-stacks --stack-name "$STACK" \
          --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
DATA_BUCKET=$(out DataBucketName); SITE_BUCKET=$(out SiteBucketName); FN=$(out KpiBuilderFunctionName)

echo "==> 5/6 Uploading the data lake to s3://$DATA_BUCKET"
aws s3 sync data "s3://$DATA_BUCKET/" --exclude "sample/*" --exclude "*.csv" --delete --only-show-errors

echo "==> 6/6 Building KPIs (Athena)"
aws lambda invoke --function-name "$FN" --cli-read-timeout 310 /tmp/kpi_result.json >/dev/null
cat /tmp/kpi_result.json; echo
aws s3 ls "s3://$SITE_BUCKET/data/"
