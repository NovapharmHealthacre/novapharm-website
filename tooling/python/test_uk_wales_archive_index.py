import unittest
from uk_wales_archive_index import inventory, parse_index, BASE, ROOT, SOURCES

SOURCE = "nwssp.gp-prescribing"
PAGE = BASE + ROOT + SOURCES[SOURCE][0] + "/"
def html(*links):
    return "".join(f'<a href="{href}">{label}</a>' for href,label in links).encode()
def link(suffix, label):
    return (ROOT + SOURCES[SOURCE][0] + "/" + suffix + "/",label)

class ArchiveIndexTest(unittest.TestCase):
    def test_pages_and_amendments(self):
        calls = []
        def fetch(url):
            calls.append(url)
            if url == PAGE:
                return html(link("sep-2026","GP Data Extract - September 2026"),
                            ("?startRow=21","2"),("https://bad.invalid/","GP Data Extract - June 2026"))
            if url == PAGE+"?startRow=21":
                return html(link("aug-2024","GP Data Extract - August 2024"),
                            link("aug-2024-amended","GP Data Extract - August 2024 - AMENDED"),
                            link("dec-2023","GP Data Extract - Dec 2023"),
                            ("?startRow=1","1"))
            raise AssertionError("unexpected request")
        result=inventory(SOURCE,fetch=fetch,pause=lambda _:None)
        self.assertEqual(calls,[PAGE,PAGE+"?startRow=21"])
        self.assertEqual(result["listed_periods"],["2023-12","2024-08","2026-09"])
        self.assertEqual(result["multiple_listing_periods"],["2024-08"])
        self.assertEqual(result["publisher_described_members"],3)
        self.assertFalse(result["historical_denominator_verified"])
        self.assertEqual(result["archive_bytes_read"],0)
        self.assertFalse(result["can_publish"])
    def test_reject_foreign_and_wrong_family(self):
        with self.assertRaises(ValueError):
            parse_index(SOURCE,html(("https://bad.invalid/","GP Data Extract - September 2026"),
                (ROOT+"unrelated/file/","GP Data Extract - September 2026")),PAGE)
    def test_no_download_or_pagination_escape(self):
        rows,starts=parse_index(SOURCE,html(link("sep-2026","GP Data Extract - September 2026"),
            ("?startRow=999","50"),("?startRow=21&extra=1","2"),
            ("https://bad.invalid/?startRow=21","2")),PAGE)
        self.assertEqual(len(rows),1)
        self.assertEqual(starts,set())
        self.assertFalse(rows[0]["can_ingest"])
    def test_missing_list_is_failure_not_empty_inventory(self):
        with self.assertRaises(ValueError):
            inventory(SOURCE,fetch=lambda _:b"<html>Unavailable</html>",pause=lambda _:None)

    def test_historic_pharmacist_extract_labels(self):
        source = "nwssp.independent-pharmacist-prescribing"
        family = ROOT + SOURCES[source][0] + "/"
        page = BASE + family + "?startRow=61"
        rows, starts = parse_index(source,html(
            (family+"june-2021/","Independent Prescriber Pharmacy Extract - June 2021"),
            (family+"dec-2024/","Independent Prescriber Pharmacist - December 2024"),
            (family+"jul-2026/","Independent Prescriber Pharmacy - July 2026")),page)
        self.assertEqual([x["period"] for x in rows],["2021-06","2024-12","2026-07"])
        self.assertTrue(all(x["can_ingest"] is False for x in rows))

    def test_observed_dental_title_variants_and_short_years(self):
        source = "nwssp.dental-prescribing"
        family = ROOT + SOURCES[source][0] + "/"
        page = BASE + family
        rows,_ = parse_index(source,html(
            (family+"dec-2024/","Dental Prescribing Extract - December 2024"),
            (family+"may-2023/","Dental Prescriber Extracts - May 2023"),
            (family+"nov-2023/","Dental Prescriber Data - November 2023"),
            (family+"jun-2022/","Dental Prescriber Extract - June 22"),
            (family+"jan-2024/","Dental Prescribing Extract - January 24"),
            (family+"aug-2024-amended/","Dental Prescribing Extract - August 2024 - AMENDED"),
            (family+"ambiguous/","Dental Prescriber Extract - June 99")),page)
        self.assertEqual([r["period"] for r in rows],["2024-12","2023-05","2023-11","2022-06","2024-01","2024-08"])
        self.assertTrue(rows[-1]["amended_label"])
        self.assertTrue(all(r["can_ingest"] is False for r in rows))

    def test_short_pharmacist_year_and_explicit_calendar_gap(self):
        source = "nwssp.independent-pharmacist-prescribing"
        family = ROOT + SOURCES[source][0] + "/"
        result = inventory(source, fetch=lambda _:html(
            (family+"jan-2024/","Independent Prescriber Pharmacist - January 24"),
            (family+"mar-2024/","Independent Prescriber Pharmacist - March 2024")),pause=lambda _:None)
        self.assertEqual(result["observed_calendar_months"],3)
        self.assertEqual(result["unresolved_calendar_months"],["2024-02"])
        self.assertFalse(result["historical_denominator_verified"])

if __name__ == "__main__":
    unittest.main()
