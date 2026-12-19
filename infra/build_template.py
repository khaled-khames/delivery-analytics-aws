"""
Builds infra/template.yaml (AWS SAM) from the actual Parquet schemas, so the
Glue/Athena table definitions always match the generated data.

Usage:
    python infra/build_template.py        # needs ./data generated first
"""

from __future__ import annotations

import glob
from pathlib import Path

import pyarrow.parquet as pq
import yaml

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

PARTITIONED = ["orders", "order_items", "funnel_daily", "store_availability", "pos_orders"]
SINGLE = ["settlements", "staff_deductions"]
DIMS = ["brands", "branches", "platforms", "contracts", "listings", "menu_items"]

TYPE_MAP = {
    "string": "string", "large_string": "string",
    "int64": "bigint", "int32": "int", "double": "double", "float": "float", "bool": "boolean",
}


def columns(path_glob: str) -> list[dict]:
    schema = pq.read_schema(glob.glob(path_glob, recursive=True)[0])
    return [{"Name": n, "Type": TYPE_MAP.get(str(schema.field(n).type), "string")} for n in schema.names]


def glue_table(logical: str, name: str, cols: list[dict], prefix: str, partitioned: bool) -> dict:
    params = {"classification": "parquet", "EXTERNAL": "TRUE"}
    table_input = {
        "Name": name,
        "TableType": "EXTERNAL_TABLE",
        "Parameters": params,
        "StorageDescriptor": {
            "Columns": cols,
            "Location": {"Fn::Sub": f"s3://${{DataBucket}}/{prefix}/"},
            "InputFormat": "org.apache.hadoop.hive.ql.io.parquet.MapredParquetInputFormat",
            "OutputFormat": "org.apache.hadoop.hive.ql.io.parquet.MapredParquetOutputFormat",
            "SerdeInfo": {"SerializationLibrary": "org.apache.hadoop.hive.ql.io.parquet.serde.ParquetHiveSerDe"},
        },
    }
    if partitioned:
        table_input["PartitionKeys"] = [{"Name": "year", "Type": "string"}, {"Name": "month", "Type": "string"}]
        params.update({
            "projection.enabled": "true",
            "projection.year.type": "integer", "projection.year.range": "2026,2030",
            "projection.month.type": "integer", "projection.month.range": "1,12", "projection.month.digits": "2",
            "storage.location.template": {"Fn::Sub": f"s3://${{DataBucket}}/{prefix}/year=${{!year}}/month=${{!month}}/"},
        })
    return {
        logical: {
            "Type": "AWS::Glue::Table",
            "Properties": {
                "CatalogId": {"Ref": "AWS::AccountId"},
                "DatabaseName": {"Ref": "GlueDatabase"},
                "TableInput": table_input,
            },
        }
    }


def camel(s: str) -> str:
    return "".join(p.capitalize() for p in s.split("_"))


def build() -> dict:
    resources: dict = {
        "DataBucket": {
            "Type": "AWS::S3::Bucket",
            "Properties": {
                "PublicAccessBlockConfiguration": {
                    "BlockPublicAcls": True, "BlockPublicPolicy": True,
                    "IgnorePublicAcls": True, "RestrictPublicBuckets": True},
                "BucketEncryption": {"ServerSideEncryptionConfiguration": [
                    {"ServerSideEncryptionByDefault": {"SSEAlgorithm": "AES256"}}]},
            },
        },
        "AthenaResultsBucket": {
            "Type": "AWS::S3::Bucket",
            "Properties": {
                "PublicAccessBlockConfiguration": {
                    "BlockPublicAcls": True, "BlockPublicPolicy": True,
                    "IgnorePublicAcls": True, "RestrictPublicBuckets": True},
                "LifecycleConfiguration": {"Rules": [{"Id": "expire-query-results", "Status": "Enabled",
                                                      "ExpirationInDays": 7}]},
            },
        },
        "SiteBucket": {
            "Type": "AWS::S3::Bucket",
            "Properties": {
                "PublicAccessBlockConfiguration": {
                    "BlockPublicAcls": True, "BlockPublicPolicy": True,
                    "IgnorePublicAcls": True, "RestrictPublicBuckets": True},
            },
        },
        # Dashboard: private bucket served only through CloudFront (Origin Access Control).
        "SiteOriginAccessControl": {
            "Type": "AWS::CloudFront::OriginAccessControl",
            "Properties": {"OriginAccessControlConfig": {
                "Name": {"Fn::Sub": "${ProjectName}-site-oac"},
                "OriginAccessControlOriginType": "s3",
                "SigningBehavior": "always", "SigningProtocol": "sigv4"}},
        },
        "SiteDistribution": {
            "Type": "AWS::CloudFront::Distribution",
            "Properties": {"DistributionConfig": {
                "Comment": {"Fn::Sub": "${ProjectName} dashboard"},
                "Enabled": True,
                "DefaultRootObject": "index.html",
                "HttpVersion": "http2and3",
                "PriceClass": "PriceClass_200",  # includes Middle East edge locations
                "Origins": [{
                    "Id": "site",
                    "DomainName": {"Fn::GetAtt": ["SiteBucket", "RegionalDomainName"]},
                    "OriginAccessControlId": {"Fn::GetAtt": ["SiteOriginAccessControl", "Id"]},
                    "S3OriginConfig": {"OriginAccessIdentity": ""},
                }],
                "DefaultCacheBehavior": {
                    "TargetOriginId": "site", "ViewerProtocolPolicy": "redirect-to-https", "Compress": True,
                    "CachePolicyId": "658327ea-f89d-4fab-a63d-7e88639e58f6",           # Managed-CachingOptimized
                    "ResponseHeadersPolicyId": "67f7725c-6f97-4210-82d7-5512b31e9d03",  # Managed-SecurityHeadersPolicy
                },
                "CacheBehaviors": [{
                    # KPI JSON is rewritten daily by the Lambda: never serve a stale copy
                    "PathPattern": "data/*",
                    "TargetOriginId": "site", "ViewerProtocolPolicy": "redirect-to-https", "Compress": True,
                    "CachePolicyId": "4135ea2d-6df8-44a3-9df3-4b5a84be39ad",           # Managed-CachingDisabled
                    "ResponseHeadersPolicyId": "67f7725c-6f97-4210-82d7-5512b31e9d03",
                }],
            }},
        },
        "SiteBucketPolicy": {
            "Type": "AWS::S3::BucketPolicy",
            "Properties": {
                "Bucket": {"Ref": "SiteBucket"},
                "PolicyDocument": {"Version": "2012-10-17", "Statement": [{
                    "Sid": "AllowCloudFrontRead",
                    "Effect": "Allow",
                    "Principal": {"Service": "cloudfront.amazonaws.com"},
                    "Action": "s3:GetObject",
                    "Resource": {"Fn::Sub": "${SiteBucket.Arn}/*"},
                    "Condition": {"StringEquals": {"AWS:SourceArn": {
                        "Fn::Sub": "arn:aws:cloudfront::${AWS::AccountId}:distribution/${SiteDistribution}"}}},
                }]},
            },
        },
        "GlueDatabase": {
            "Type": "AWS::Glue::Database",
            "Properties": {
                "CatalogId": {"Ref": "AWS::AccountId"},
                "DatabaseInput": {"Name": "delivery_analytics_db",
                                  "Description": "Delivery apps analytics data lake (synthetic data)"},
            },
        },
        "AthenaWorkGroup": {
            "Type": "AWS::Athena::WorkGroup",
            "Properties": {
                "Name": {"Fn::Sub": "${ProjectName}-wg"},
                "RecursiveDeleteOption": True,
                "WorkGroupConfiguration": {
                    "EnforceWorkGroupConfiguration": True,
                    "PublishCloudWatchMetricsEnabled": True,
                    # guard rail: no single query may scan more than 1 GB
                    "BytesScannedCutoffPerQuery": 1073741824,
                    "ResultConfiguration": {"OutputLocation": {"Fn::Sub": "s3://${AthenaResultsBucket}/results/"}},
                },
            },
        },
        "KpiBuilderFunction": {
            "Type": "AWS::Serverless::Function",
            "Properties": {
                "FunctionName": {"Fn::Sub": "${ProjectName}-kpi-builder"},
                "Description": "Runs the KPI SQL on Athena and publishes JSON datasets for the dashboard",
                "CodeUri": "../lambda/kpi_builder/",
                "Handler": "app.handler",
                "Runtime": "python3.13",
                "Timeout": 300,
                "MemorySize": 256,
                "Environment": {"Variables": {
                    "GLUE_DATABASE": {"Ref": "GlueDatabase"},
                    "ATHENA_WORKGROUP": {"Ref": "AthenaWorkGroup"},
                    "OUTPUT_BUCKET": {"Ref": "SiteBucket"},
                    "OUTPUT_PREFIX": "data/",
                }},
                "Policies": [
                    {"S3ReadPolicy": {"BucketName": {"Ref": "DataBucket"}}},
                    {"S3CrudPolicy": {"BucketName": {"Ref": "AthenaResultsBucket"}}},
                    {"S3CrudPolicy": {"BucketName": {"Ref": "SiteBucket"}}},
                    {"AthenaQueryPolicy": {"WorkGroupName": {"Ref": "AthenaWorkGroup"}}},
                    {"Statement": [{
                        "Effect": "Allow",
                        "Action": ["glue:GetDatabase", "glue:GetTable", "glue:GetTables",
                                   "glue:GetPartition", "glue:GetPartitions"],
                        "Resource": [
                            {"Fn::Sub": "arn:aws:glue:${AWS::Region}:${AWS::AccountId}:catalog"},
                            {"Fn::Sub": "arn:aws:glue:${AWS::Region}:${AWS::AccountId}:database/${GlueDatabase}"},
                            {"Fn::Sub": "arn:aws:glue:${AWS::Region}:${AWS::AccountId}:table/${GlueDatabase}/*"},
                        ],
                    }]},
                ],
                "Events": {
                    "Daily": {"Type": "Schedule",
                              # 03:00 UTC = 06:00 Riyadh
                              "Properties": {"Schedule": "cron(0 3 * * ? *)",
                                             "Description": "Refresh KPIs every morning"}},
                },
            },
        },
    }

    for t in PARTITIONED:
        resources.update(glue_table(f"{camel(t)}Table", t, columns(f"{DATA}/{t}/**/*.parquet"), t, True))
    for t in SINGLE:
        resources.update(glue_table(f"{camel(t)}Table", t, columns(f"{DATA}/{t}/*.parquet"), t, False))
    for t in DIMS:
        resources.update(glue_table(f"Dim{camel(t)}Table", f"dim_{t}",
                                    columns(f"{DATA}/dims/{t}/*.parquet"), f"dims/{t}", False))

    return {
        "AWSTemplateFormatVersion": "2010-09-09",
        "Transform": "AWS::Serverless-2016-10-31",
        "Description": "Delivery Apps Analytics on AWS - S3 data lake, Glue catalog, Athena, Lambda KPI builder, CloudFront dashboard",
        "Parameters": {"ProjectName": {"Type": "String", "Default": "delivery-analytics",
                                       "AllowedPattern": "[a-z0-9-]+"}},
        "Resources": resources,
        "Outputs": {
            "DataBucketName": {"Value": {"Ref": "DataBucket"}},
            "SiteBucketName": {"Value": {"Ref": "SiteBucket"}},
            "DashboardUrl": {"Value": {"Fn::Sub": "https://${SiteDistribution.DomainName}/"}},
            "DistributionId": {"Value": {"Ref": "SiteDistribution"}},
            "AthenaWorkGroupName": {"Value": {"Ref": "AthenaWorkGroup"}},
            "GlueDatabaseName": {"Value": {"Ref": "GlueDatabase"}},
            "KpiBuilderFunctionName": {"Value": {"Ref": "KpiBuilderFunction"}},
        },
    }


def main() -> None:
    template = build()
    header = "# GENERATED by infra/build_template.py from the Parquet schemas - do not edit by hand.\n"
    (ROOT / "infra" / "template.yaml").write_text(header + yaml.safe_dump(template, sort_keys=False, width=120))
    print("infra/template.yaml written with", len(template["Resources"]), "resources")


if __name__ == "__main__":
    main()
