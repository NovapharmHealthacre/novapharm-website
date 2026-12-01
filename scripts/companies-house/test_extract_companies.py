import csv
import sqlite3
import tempfile
import unittest
from pathlib import Path
from extract_companies import REQUIRED, extract

class ExtractionTest(unittest.TestCase):
    def test_active_multisector_and_deduplication(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder); source=root/'fixture.csv'; output=root/'prospects.sqlite'
            base=dict.fromkeys(REQUIRED,'')
            base.update({'CompanyName':'Synthetic pharmacy','CompanyNumber':'00000001','CompanyStatus':'Active','SICCode.SicText_1':'47730 - Dispensing chemist','SICCode.SicText_2':'46460 - Wholesale','RegAddress.PostCode':'SW1A 1AA'})
            with source.open('w',newline='') as handle:
                writer=csv.DictWriter(handle,fieldnames=sorted(REQUIRED)); writer.writeheader(); writer.writerows([base,base,{**base,'CompanyNumber':'00000002','CompanyStatus':'Dissolved'},{**base,'CompanyNumber':'00000003','SICCode.SicText_1':'99999 - Other','SICCode.SicText_2':''}])
            result=extract([source],output,'2026-11-01')
            self.assertEqual(result['rows_scanned'],4); self.assertEqual(result['unique_prospects'],1); self.assertEqual(result['sector_counts'],{'46460':1,'47730':1})
            with sqlite3.connect(output) as db:
                self.assertEqual(db.execute('SELECT company_number,postcode_district,marketing_eligible FROM prospects').fetchone(),('00000001','SW1A',0))
                with self.assertRaises(sqlite3.IntegrityError): db.execute('UPDATE prospects SET marketing_eligible=1')
            with self.assertRaises(FileExistsError): extract([source],output,'2026-11-01')
    def test_invalid_header_fails_closed(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder); source=root/'bad.csv'; output=root/'prospects.sqlite'; source.write_text('bad\nvalue\n')
            with self.assertRaises(ValueError): extract([source],output,'2026-11-01')
            self.assertFalse(output.exists())

if __name__=='__main__': unittest.main()
