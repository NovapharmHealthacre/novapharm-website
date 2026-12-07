"""Bounded NWSSP historical archive index observation. No archive GETs or rights grants."""
import hashlib
import json
import re
import sys
import time
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit, parse_qs
from urllib.request import Request, build_opener, HTTPRedirectHandler

BASE = "https://nwssp.nhs.wales"
ROOT = "/ourservices/primary-care-services/primary-care-services-documents/"
SOURCES = {
    "nwssp.gp-prescribing": ("general-practice-prescribing-data-extract-docs", "GP Data Extract", 3),
    "nwssp.hospital-prescribing": ("hospital-prescribing-data-extract-docs", "Hospital Data Extract", 3),
    "nwssp.dental-prescribing": ("dental-prescriber-extracts", "Dental Prescrib(?:er (?:Extracts?|Data)|ing Extracts?)", 3),
    "nwssp.independent-pharmacist-prescribing": ("ip-pharmacist-data-extracts", "Independent Prescriber (?:Pharmacy|Pharmacist)(?: Extract)?", 4),
}
MONTHS = {m.lower(): i for i, m in enumerate(
    "January February March April May June July August September October November December".split(), 1)}
MONTHS.update({m[:3]: i for m, i in list(MONTHS.items())})
MONTHS["sept"] = 9
MAX_BYTES = 2_000_000
MAX_PAGES = 20
MAX_ROWS = 400

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("NWSSP redirect refused")

class Anchors(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.active = None
        self.links = []
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.active = [dict(attrs).get("href", ""), []]
    def handle_data(self, data):
        if self.active is not None:
            self.active[1].append(data)
    def handle_endtag(self, tag):
        if tag == "a" and self.active is not None:
            href, parts = self.active
            self.links.append((href, " ".join("".join(parts).split())))
            self.active = None

def safe_url(href, page):
    if not isinstance(href, str) or len(href) > 2048 or any(ord(c) < 33 or ord(c) == 127 for c in href) or "\\" in href:
        return None
    u = urlsplit(urljoin(page, href))
    if u.scheme != "https" or u.netloc != "nwssp.nhs.wales" or u.fragment or "%" in u.path:
        return None
    return u

def parse_index(source, payload, page):
    slug, prefix, _ = SOURCES[source]
    path = ROOT + slug + "/"
    if len(payload) > MAX_BYTES:
        raise ValueError("index exceeds metadata limit")
    parser = Anchors()
    parser.feed(payload.decode("utf-8", errors="strict"))
    pattern = re.compile(r"^" + prefix + r"\s*[-–]\s*([A-Za-z]+)\s+(20\d{2}|2[0-9])(?:\s*[-–]?\s*(AMENDED|REVISED|UPDATED|CORRECTED))?$", re.I)
    rows, starts = [], set()
    for href, label in parser.links:
        u = safe_url(href, page)
        if not u:
            continue
        if u.path.rstrip("/") == path.rstrip("/") and label.isascii() and label.isdigit():
            q = parse_qs(u.query)
            if set(q) == {"startRow"} and len(q["startRow"]) == 1:
                s = q["startRow"][0]
                if re.fullmatch(r"[0-9]{1,3}", s) and 1 <= int(s) <= 381 and (int(s)-1)%20 == 0:
                    starts.add(int(s))
            continue
        m = pattern.fullmatch(label)
        if not m or not u.path.startswith(ROOT) or not u.path.startswith(path) or u.path == path or u.query:
            continue
        month = MONTHS.get(m[1].lower())
        if not month:
            continue
        # Two-digit years are admitted only for the documented 2020s archive naming convention.
        year = int(m[2]) + (2000 if len(m[2]) == 2 else 0)
        # Store candidate identity only; never follow archive links.
        url = u.geturl()
        key = hashlib.sha256((source + "\n" + url + "\n" + label).encode()).hexdigest()
        rows.append({"listing_id": key, "period": f"{year:04}-{month:02}", "label": label,
                     "url": url, "amended_label": bool(m[3]), "can_ingest": False})
    if not rows:
        raise ValueError("no recognized publisher archive listings")
    return rows, starts

def fetch_page(url):
    req = Request(url, headers={"Accept":"text/html","User-Agent":"NovaPharm-private-NWSSP-index-review/1.0"})
    with build_opener(NoRedirect()).open(req, timeout=15) as response:
        if response.status != 200 or response.geturl() != url or response.headers.get_content_type() != "text/html":
            raise ValueError("unexpected official index response")
        payload = response.read(MAX_BYTES+1)
    if len(payload) > MAX_BYTES:
        raise ValueError("index exceeds metadata limit")
    return payload

def inventory(source, fetch=fetch_page, pause=time.sleep):
    slug, _, members = SOURCES[source]
    base = BASE + ROOT + slug + "/"
    pending, visited, rows, receipts = {1}, set(), {}, []
    while pending:
        if len(visited) >= MAX_PAGES:
            raise ValueError("pagination cap reached; completeness unknown")
        start = min(pending); pending.remove(start)
        page = base if start == 1 else base + "?startRow=" + str(start)
        payload = fetch(page)
        try:
            listings, starts = parse_index(source, payload, page)
        except ValueError as exc:
            raise ValueError(f"{source} index startRow={start}: {exc}") from exc
        visited.add(start)
        pending.update(starts - visited)
        receipts.append({"start_row":start,"response_sha256":hashlib.sha256(payload).hexdigest()})
        for row in listings:
            rows[row["listing_id"]] = row
        if len(rows) > MAX_ROWS:
            raise ValueError("listing cap reached")
        if pending:
            pause(0.5)
    periods = sorted({r["period"] for r in rows.values()})
    versions = {p:sum(r["period"] == p for r in rows.values()) for p in periods}
    first_year, first_month = map(int, periods[0].split("-"))
    last_year, last_month = map(int, periods[-1].split("-"))
    calendar = [f"{n//12:04}-{n%12+1:02}" for n in range(first_year*12+first_month-1,last_year*12+last_month)]
    missing = sorted(set(calendar)-set(periods))
    return {"source_id":source,"observed_at":datetime.now(timezone.utc).isoformat(),
            "page_receipts":receipts,"listed_periods":periods,
            "listings":sorted(rows.values(),key=lambda x:(x["period"],x["listing_id"])),
            "multiple_listing_periods":[p for p,n in versions.items() if n > 1],
            "observed_calendar_months":len(calendar), "unresolved_calendar_months":missing,
            "publisher_described_members":members,"archive_members_verified":False,
            "historical_denominator_verified":False,"source_rights_approved":False,
            "archive_bytes_read":0,"accepted_observations":0,"can_publish":False}

if __name__ == "__main__":
    result, failures = [], []
    for source in SOURCES:
        try:
            result.append(inventory(source))
        except (ValueError, OSError) as exc:
            failures.append({"source_id":source,"error_type":type(exc).__name__})
            print(f"{source}: {exc}", file=sys.stderr)
    json.dump({"status":"partial-failed" if failures else "index-only","sources":result,"failures":failures,"can_publish":False},sys.stdout,indent=2)
    print()
    sys.exit(1 if failures else 0)
