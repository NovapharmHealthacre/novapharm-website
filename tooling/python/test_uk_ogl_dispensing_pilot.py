import io
import unittest
from uk_ogl_dispensing_pilot import (scan_csv, eligible, PACKAGE, RESOURCE, SLUG, DOWNLOAD, ATTRIBUTION, validate_bulk_redirect, STORAGE_HOST)

class OpenDataPilotTest(unittest.TestCase):
    def test_projection_excludes_names_and_does_not_sum_services(self):
        rows=scan_csv(io.StringIO("YEAR_MONTH,PHARMACY_ACCOUNT_TYPE,VALUE,CONTRACTOR_NAME,CONTENT\n2025-12,PC,12,Private Name,A\n202512,PC,NA,Other Name,B\n2025-12,AC,19,Name,C\n"))
        self.assertEqual(rows["pharmacy","source_rows"],2)
        self.assertEqual(rows["pharmacy","numeric_value_rows"],1)
        self.assertEqual(rows["pharmacy","other_value_rows"],1)
        self.assertEqual(rows["appliance","source_rows"],1)
        self.assertNotIn("Private Name",str(rows))
    def test_period_and_schema_fail_closed(self):
        for data in ("YEAR_MONTH,PHARMACY_ACCOUNT_TYPE,VALUE\n2025-11,PC,2\n",
                     "YEAR_MONTH,PHARMACY_ACCOUNT_TYPE,VALUE\n2025-12,PC,2,extra\n",
                     "YEAR_MONTH,VALUE\n2025-12,2\n"):
            with self.assertRaises(ValueError):
                scan_csv(io.StringIO(data))
    def test_exact_source_ogl_and_resource_identity(self):
        p={"id":PACKAGE,"name":SLUG,"license_id":"OGL-UK-3.0","resources":[{"id":RESOURCE}]}
        r={"id":RESOURCE,"package_id":PACKAGE,"url":DOWNLOAD,"name":"DISPENSING_DATA_202512","format":"text/csv"}
        self.assertTrue(eligible(p,r,ATTRIBUTION.encode()))
        with self.assertRaises(ValueError):
            eligible({**p,"license_id":"unknown"},r,ATTRIBUTION.encode())
        with self.assertRaises(ValueError):
            eligible(p,{**r,"url":"https://example.invalid/file"},ATTRIBUTION.encode())
        with self.assertRaises(ValueError):
            eligible(p,r,b"changed terms")

    def test_publisher_bulk_redirect_origin_is_strict(self):
        good="https://"+STORAGE_HOST+"/object.csv?X-Amz-Signature=example"
        self.assertEqual(validate_bulk_redirect(good),good)
        for target in (None,"http://"+STORAGE_HOST+"/file",
                       "https://"+STORAGE_HOST+".evil.invalid/file",
                       "https://"+STORAGE_HOST+"@evil.invalid/file",
                       "https://"+STORAGE_HOST+":443/file",
                       "https://"+STORAGE_HOST+"/file#fragment",
                       "https://"+STORAGE_HOST+"/",
                       "https://example.invalid/file"):
            with self.assertRaises(ValueError):
                validate_bulk_redirect(target)

if __name__=="__main__":
    unittest.main()
