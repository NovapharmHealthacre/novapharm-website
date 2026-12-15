"""One-resource NHSBSA OGL pilot: bulk CSV -> non-identifying QA aggregates -> Parquet.

No AWS credentials, production database writes, raw-file retention, product
terminology, or AI calls. A publisher licence is not an application release.
"""
import csv
import hashlib
import html
import json
import re
import sqlite3
import sys
import tempfile
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
from urllib.parse import urlsplit

BASE = "https://opendata.nhsbsa.net"
SLUG = "pharmacy-and-appliance-contractor-dispensing-data"
PACKAGE = "25230765-9494-4fde-b3fc-af9c00037dfb"
RESOURCE = "a6f2ef38-3607-4d20-8d20-547079c07080"
PERIOD = "2025-12"
PAGE = BASE + "/dataset/" + SLUG
DOWNLOAD = BASE + "/dataset/" + PACKAGE + "/resource/" + RESOURCE + "/download/dispensing_data_202512.csv"
ATTRIBUTION = "NHSBSA Copyright 2025-2026"
LICENCE = "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
MAX_BYTES = 128 * 1024 * 1024
MAX_ROWS = 2_000_000
META_MAX = 16 * 1024 * 1024
SHA = re.compile(r"[a-f0-9]{64}")

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("publisher redirect refused")

# Same exact storage origin already pinned by the merged NHSBSA EPD archive client.
STORAGE_HOST = "83025b28472d6aa2bf5ae59f3724aa78.eu.r2.cloudflarestorage.com"

def validate_bulk_redirect(target):
    if not isinstance(target,str) or len(target)>8192 or any(ord(c)<33 or ord(c)==127 for c in target) or "\\" in target:
        raise ValueError("unsafe bulk redirect")
    u=urlsplit(target)
    if u.scheme!="https" or u.netloc!=STORAGE_HOST or u.fragment or not u.path or u.path=="/":
        raise ValueError("unapproved bulk storage origin")
    return target

def open_fixed(url):
    if url not in (PAGE, DOWNLOAD, BASE+"/api/3/action/package_show?id="+SLUG,
                   BASE+"/api/3/action/resource_show?id="+RESOURCE):
        raise ValueError("unexpected publisher endpoint")
    req = Request(url, headers={"User-Agent":"NovaPharm-open-data-pilot/1.0","Accept-Encoding":"identity"})
    opener=build_opener(NoRedirect())
    # Metadata never redirects. Follow at most one provider-selected bulk redirect
    # to the pre-existing NHSBSA storage origin, with no cookies or authentication.
    # Never log signed redirect URLs.
    if url==DOWNLOAD:
        class CaptureBulkRedirect(HTTPRedirectHandler):
            def redirect_request(self, req, fp, code, msg, headers, newurl):
                raise HTTPError(req.full_url,code,"bulk redirect",headers,fp)
        try:
            response=build_opener(CaptureBulkRedirect()).open(req,timeout=30)
        except HTTPError as exc:
            try:
                if exc.code not in (301,302,303,307,308):
                    raise ValueError("publisher bulk request failed") from None
                destination=validate_bulk_redirect(exc.headers.get("Location"))
            finally:
                exc.close()
            req=Request(destination,headers={"User-Agent":"NovaPharm-open-data-pilot/1.0","Accept-Encoding":"identity"})
            try:
                response=opener.open(req,timeout=30)
            except HTTPError as exc:
                exc.close()
                raise ValueError("publisher bulk storage request failed") from None
            url=destination
    else:
        response=opener.open(req,timeout=30)
    if response.status != 200 or response.geturl() != url:
        response.close()
        raise ValueError("unexpected publisher response")
    return response

def read_meta(url):
    with open_fixed(url) as response:
        body = response.read(META_MAX+1)
    if len(body)>META_MAX:
        raise ValueError("metadata too large")
    return body

def result(body):
    obj = json.loads(body)
    if obj.get("success") is not True or not isinstance(obj.get("result"), dict):
        raise ValueError("invalid CKAN envelope")
    return obj["result"]

def eligible(package, resource, page):
    # Source- and resource-specific review; never interpret a generic OGL label
    # as permission to reuse third-party names, codes or personal information.
    if (package.get("id") != PACKAGE or package.get("name") != SLUG
        or str(package.get("license_id","")).upper() != "OGL-UK-3.0"
        or resource.get("id") != RESOURCE or resource.get("package_id") != PACKAGE
        or resource.get("url") != DOWNLOAD
        or resource.get("name") != "DISPENSING_DATA_202512"
        or resource.get("state","active") != "active"
        or str(resource.get("format","")).lower() not in ("csv","text/csv")):
        raise ValueError("source licence or pinned resource identity changed")
    matches = [r for r in package.get("resources",[]) if r.get("id")==RESOURCE]
    if len(matches)!=1:
        raise ValueError("ambiguous resource identity")
    if ATTRIBUTION not in html.unescape(page.decode("utf-8",errors="strict")):
        raise ValueError("publisher attribution changed")
    return True

def scan_csv(stream):
    counts = Counter()
    reader = csv.reader(stream, strict=True)
    headers = next(reader)
    if len(headers)!=len(set(headers)) or len(headers)>128:
        raise ValueError("invalid schema")
    required = ("YEAR_MONTH","PHARMACY_ACCOUNT_TYPE","VALUE")
    if not set(required).issubset(headers):
        raise ValueError("unsupported publisher schema")
    p,t,v = (headers.index(k) for k in required)
    for row in reader:
        if len(row)!=len(headers) or row[p].strip() not in (PERIOD,PERIOD.replace("-","")):
            raise ValueError("invalid row shape or period")
        key = row[t].strip().lower()
        kind = {"pharmacy":"pharmacy","appliance":"appliance","pc":"pharmacy","ac":"appliance"}.get(key,"unclassified")
        # Only row counts and numeric-value presence. No cross-service sums.
        counts[(kind,"source_rows")] += 1
        if re.fullmatch(r"[0-9]+(?:\.[0-9]+)?",row[v].strip()):
            counts[(kind,"numeric_value_rows")] += 1
        else:
            counts[(kind,"other_value_rows")] += 1
        if reader.line_num > MAX_ROWS+1:
            raise ValueError("row cap exceeded")
    if not counts:
        raise ValueError("no source rows")
    return counts

def run(output):
    import pyarrow as pa
    import pyarrow.parquet as pq
    package_body=read_meta(BASE+"/api/3/action/package_show?id="+SLUG)
    resource_body=read_meta(BASE+"/api/3/action/resource_show?id="+RESOURCE)
    page=read_meta(PAGE)
    resource=result(resource_body)
    eligible(result(package_body),resource,page)
    expected=resource.get("sha256") or resource.get("hash")
    if not isinstance(expected,str) or not SHA.fullmatch(expected):
        expected=None
    started=time.monotonic()
    digest=hashlib.sha256()
    size=0
    # Anonymous temporary file; never uploaded or retained after this process.
    with tempfile.TemporaryFile(mode="w+b") as tmp:
        with open_fixed(DOWNLOAD) as response:
            if response.headers.get_content_type() not in ("text/csv","application/octet-stream","application/csv","text/plain"):
                raise ValueError("unexpected bulk file content type")
            while chunk:=response.read(1024*1024):
                size+=len(chunk)
                if size>MAX_BYTES or time.monotonic()-started>180:
                    raise ValueError("bulk transfer cap exceeded")
                digest.update(chunk);tmp.write(chunk)
        if not size or (expected and digest.hexdigest()!=expected):
            raise ValueError("bulk resource checksum mismatch")
        advertised=resource.get("size")
        if str(advertised).isdigit() and int(advertised)>0 and int(advertised)!=size:
            raise ValueError("bulk resource size mismatch")
        tmp.seek(0)
        import io
        with io.TextIOWrapper(tmp,encoding="utf-8-sig",errors="strict",newline="") as stream:
            counts=scan_csv(stream)
    after=read_meta(BASE+"/api/3/action/resource_show?id="+RESOURCE)
    # Compare parsed JSON rather than unrelated response envelope formatting.
    if result(after)!=resource:
        raise ValueError("publisher resource changed during processing")
    rows=[]
    for kind in sorted({k[0] for k in counts}):
        rows.append({"source_id":"nhsbsa.pharmacy-activity","period":PERIOD,
                     "resource_id":RESOURCE,"account_type":kind,
                     "source_rows":counts[kind,"source_rows"],
                     "numeric_value_rows":counts[kind,"numeric_value_rows"],
                     "other_value_rows":counts[kind,"other_value_rows"],
                     "attribution":ATTRIBUTION,"licence":LICENCE})
    output=Path(output)
    output.mkdir(mode=0o700,parents=False,exist_ok=False)
    proof={"source_id":"nhsbsa.pharmacy-activity","period":PERIOD,"resource_id":RESOURCE,
           "source_url":PAGE,"licence":LICENCE,"attribution":ATTRIBUTION,
           "observed_at":datetime.now(timezone.utc).isoformat(),"bulk_bytes":size,
           "bulk_sha256":digest.hexdigest(),"advertised_checksum_matched":bool(expected),
           "metadata_sha256":hashlib.sha256(resource_body).hexdigest(),
           "terms_page_sha256":hashlib.sha256(page).hexdigest(),
           "eligible_scope":"non-identifying internal source-row quality aggregates",
           "accepted_medicine_records":0,"production_accepted":False,
           "ai_processing_activated":False,"cloud_write":False,
           "excluded_fields":"all raw values, names, addresses, identifiers and free text"}
    schema=pa.schema([
        ("source_id",pa.string()),("period",pa.string()),("resource_id",pa.string()),
        ("account_type",pa.string()),("source_rows",pa.int64()),
        ("numeric_value_rows",pa.int64()),("other_value_rows",pa.int64()),
        ("attribution",pa.string()),("licence",pa.string())],
        metadata={b"provenance":json.dumps(proof,sort_keys=True).encode()})
    path=output/"dispensing-quality.parquet"
    pq.write_table(pa.Table.from_pylist(rows,schema=schema),path,compression="zstd")
    recovered=pq.read_table(path).to_pylist()
    if recovered!=rows:
        raise ValueError("Parquet roundtrip mismatch")
    with sqlite3.connect(":memory:") as db:
        db.execute("CREATE TABLE quality (account_type TEXT PRIMARY KEY, source_rows INTEGER, numeric_rows INTEGER, other_rows INTEGER)")
        db.executemany("INSERT INTO quality VALUES (?,?,?,?)",[(r["account_type"],r["source_rows"],r["numeric_value_rows"],r["other_value_rows"]) for r in recovered])
        total,numeric,other=db.execute("SELECT SUM(source_rows), SUM(numeric_rows), SUM(other_rows) FROM quality").fetchone()
        if total!=numeric+other or total<=0:
            raise ValueError("SQL reconciliation mismatch")
    proof.update(source_rows=total,numeric_value_rows=numeric,other_value_rows=other,
                 parquet_rows=len(recovered),parquet_bytes=path.stat().st_size,
                 parquet_sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                 sql_roundtrip_verified=True)
    (output/"receipt.json").write_text(json.dumps(proof,indent=2,sort_keys=True)+"\n",encoding="utf-8")
    print(json.dumps(proof,sort_keys=True))

if __name__=="__main__":
    if len(sys.argv)!=2:
        raise SystemExit("usage: uk_ogl_dispensing_pilot.py NEW_OUTPUT_DIRECTORY")
    run(sys.argv[1])
