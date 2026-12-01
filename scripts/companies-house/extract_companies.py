#!/usr/bin/env python3
"""Stream official Companies House CSV/ZIP into a private, local SQLite prospect snapshot."""
import argparse
import csv
import hashlib
import io
import json
import re
import sqlite3
from contextlib import contextmanager
from datetime import date
from pathlib import Path
from zipfile import ZipFile

SIC = {'46460':'Pharmaceutical wholesale','47730':'Retail pharmacy','21100':'Pharmaceutical substances','21200':'Pharmaceutical preparations','32500':'Medical and dental equipment','47749':'Medical and orthopaedic retail','72110':'Biotechnology research','86101':'Hospitals','86210':'General medical practice','86220':'Specialist medical practice','86900':'Other human health activities','87100':'Residential nursing care','46450':'Cosmetics wholesale','47750':'Cosmetics retail','10890':'Other food manufacturing (qualification required)'}
REQUIRED = {'CompanyName','CompanyNumber','CompanyStatus','SICCode.SicText_1','SICCode.SicText_2','SICCode.SicText_3','SICCode.SicText_4','IncorporationDate','RegAddress.PostTown','RegAddress.PostCode','RegAddress.Country'}

@contextmanager
def rows(path):
    if path.suffix.lower() == '.zip':
        with ZipFile(path) as archive:
            members = [x for x in archive.infolist() if not x.is_dir() and x.filename.lower().endswith('.csv')]
            if len(members) != 1:
                raise ValueError('Expected exactly one CSV in each official ZIP')
            with archive.open(members[0]) as raw, io.TextIOWrapper(raw, encoding='utf-8-sig', errors='strict', newline='') as stream:
                yield csv.DictReader(stream)
    else:
        with path.open(encoding='utf-8-sig', errors='strict', newline='') as stream:
            yield csv.DictReader(stream)

def digest(path):
    with path.open('rb') as handle:
        return hashlib.file_digest(handle, 'sha256').hexdigest()

def extract(inputs, output, snapshot):
    snapshot = date.fromisoformat(snapshot).isoformat()
    output = Path(output)
    if output.exists():
        raise FileExistsError('Refusing to overwrite an existing snapshot')
    sources = []
    for p in inputs:
        path = Path(p)
        sources.append({'file':path.name,'sha256':digest(path)})
    if len({s['sha256'] for s in sources}) != len(sources):
        raise ValueError('Duplicate input files')
    total = 0
    try:
        with sqlite3.connect(output) as db:
            db.execute('CREATE TABLE prospects (company_number TEXT PRIMARY KEY, company_name TEXT NOT NULL, company_status TEXT NOT NULL, incorporation_date TEXT, town TEXT, postcode_district TEXT, country TEXT, sic_codes TEXT NOT NULL, snapshot_date TEXT NOT NULL, source_url TEXT NOT NULL, marketing_eligible INTEGER NOT NULL DEFAULT 0 CHECK(marketing_eligible=0))')
            db.execute('CREATE TABLE prospect_sectors (company_number TEXT NOT NULL REFERENCES prospects(company_number), sic_code TEXT NOT NULL, PRIMARY KEY(company_number,sic_code))')
            db.execute('CREATE INDEX sector_lookup ON prospect_sectors(sic_code)')
            db.execute('CREATE INDEX town_lookup ON prospects(town)')
            db.execute('CREATE TABLE provenance (snapshot_date TEXT NOT NULL, source_files TEXT NOT NULL, scanned INTEGER NOT NULL, matched INTEGER NOT NULL)')
            for path in map(Path,inputs):
                with rows(path) as reader:
                    reader.fieldnames = [x.strip() for x in (reader.fieldnames or [])]
                    if not REQUIRED.issubset(reader.fieldnames):
                        raise ValueError(f'Missing CSV fields: {sorted(REQUIRED-set(reader.fieldnames))}')
                    for row in reader:
                        total += 1
                        if row.get('CompanyStatus','').strip().casefold() != 'active': continue
                        codes = sorted({m.group(1) for i in range(1,5) if (m:=re.match(r'^\s*(\d{5})\b',row.get(f'SICCode.SicText_{i}') or '')) and m.group(1) in SIC})
                        if not codes: continue
                        number=row['CompanyNumber'].strip().upper()
                        name=row['CompanyName'].strip()
                        if not re.fullmatch(r'[A-Z0-9]{8}',number) or not name: raise ValueError('Invalid matching company identity')
                        postcode=(row['RegAddress.PostCode'] or '').strip().upper()
                        district=re.sub(r'\s*[0-9][A-Z]{2}$','',postcode).strip() if re.fullmatch(r'[A-Z]{1,2}[0-9][A-Z0-9]?\s*[0-9][A-Z]{2}',postcode) else ''
                        record=(number,name,'Active',row['IncorporationDate'],row['RegAddress.PostTown'],district,row['RegAddress.Country'],','.join(codes),snapshot,'https://find-and-update.company-information.service.gov.uk/company/'+number)
                        existing=db.execute('SELECT company_number,company_name,company_status,incorporation_date,town,postcode_district,country,sic_codes,snapshot_date,source_url FROM prospects WHERE company_number=?',(number,)).fetchone()
                        if existing is not None:
                            if existing != record: raise ValueError('Conflicting duplicate company number: '+number)
                            continue
                        db.execute('INSERT INTO prospects(company_number,company_name,company_status,incorporation_date,town,postcode_district,country,sic_codes,snapshot_date,source_url) VALUES(?,?,?,?,?,?,?,?,?,?)',record)
                        db.executemany('INSERT INTO prospect_sectors VALUES(?,?)',[(number,c) for c in codes])
            if not total: raise ValueError('Empty input snapshot')
            count=db.execute('SELECT COUNT(*) FROM prospects').fetchone()[0]
            db.execute('INSERT INTO provenance VALUES(?,?,?,?)',(snapshot,json.dumps(sources),total,count))
            counts={code:count for code,count in db.execute('SELECT sic_code, COUNT(*) FROM prospect_sectors GROUP BY sic_code ORDER BY sic_code')}
        return {'snapshot_date':snapshot,'rows_scanned':total,'unique_prospects':count,'sector_counts':counts,'source_files':sources,'marketing_eligible':0}
    except BaseException:
        output.unlink(missing_ok=True)
        raise

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot',required=True,help='Official snapshot date YYYY-MM-DD')
    parser.add_argument('--output',required=True,type=Path)
    parser.add_argument('inputs',nargs='+',type=Path,help='Official CSV or ZIP files; include every split part')
    args=parser.parse_args()
    print(json.dumps(extract(args.inputs,args.output,args.snapshot),indent=2))

if __name__=='__main__': main()
