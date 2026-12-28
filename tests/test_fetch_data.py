"""Run with: python -m unittest discover tests"""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import fetch_data

LAST = date(2026, 12, 26)


def reading(level):
    return {"stress_level": level, "sst_max": 28.5, "dhw": 1.5}


def history(last, level=1, days=fetch_data.DAYS):
    return [{"date": (last - timedelta(days=back)).isoformat(), **reading(level)} for back in range(days)]


class WeeklyTest(unittest.TestCase):
    def test_takes_the_newest_reading_of_the_week(self):
        days = {"2026-12-26": reading(2), "2026-12-25": reading(1)}
        self.assertEqual(fetch_data.weekly(days, [LAST])["stress_level"], [2])

    def test_uses_an_older_day_and_remembers_its_age(self):
        result = fetch_data.weekly({"2026-12-23": reading(3)}, [LAST])
        self.assertEqual((result["stress_level"], result["days_old"]), ([3], [3]))

    def test_week_without_readings_stays_empty(self):
        days = {"2026-12-19": reading(3), "2026-12-26": reading(None)}
        self.assertEqual(fetch_data.weekly(days, [LAST])["stress_level"], [None])


class UpdateTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.output = Path(folder.name) / "reefs.json"
        self.api = {f"reef{i}": history(LAST) for i in range(20)}

    def get(self, path):
        if path == "/stations":
            return [
                {"slug": slug, "name": slug, "latitude": 0, "longitude": 0, "region": "", "subregion": "",
                 "bleaching_threshold": 30}
                for slug in self.api
            ]
        data = self.api[path.split("/")[2].split("?")[0]]
        if data is None:
            raise OSError("no answer")
        return {"data": data}

    def update(self):
        with mock.patch.object(fetch_data, "OUTPUT", self.output), mock.patch.object(fetch_data, "get", self.get), \
                contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            fetch_data.main()
        saved = json.loads(self.output.read_text(encoding="utf-8"))
        return saved["weeks"], {station["slug"]: station for station in saved["stations"]}

    def test_saves_two_years(self):
        weeks, stations = self.update()
        self.assertEqual((len(weeks), weeks[-1], len(stations)), (105, "2026-12-26", 20))
        self.assertNotIn(None, stations["reef0"]["stress_level"])

    def test_station_that_does_not_answer_keeps_its_history(self):
        self.update()
        self.api = {slug: history(LAST + timedelta(days=1), level=2) for slug in self.api}
        self.api["reef0"] = None
        weeks, stations = self.update()
        self.assertEqual(weeks[-1], "2026-12-27")
        self.assertEqual(stations["reef0"]["stress_level"], [1] * 105)
        self.assertEqual(stations["reef1"]["stress_level"], [2] * 105)

    def test_kept_reading_does_not_pretend_to_be_new(self):
        self.update()
        for day in range(1, 8):
            self.api = {slug: history(LAST + timedelta(days=day)) for slug in self.api}
            self.api["reef0"] = None
            _, stations = self.update()
            newest = stations["reef0"]["stress_level"][-1]
            self.assertEqual(newest, 1 if day < 7 else None, f"day {day}")

    def test_gap_in_the_api_does_not_erase_saved_readings(self):
        self.update()
        self.api["reef0"] = history(LAST, days=30)
        self.assertNotIn(None, self.update()[1]["reef0"]["stress_level"])

    def test_corrected_reading_replaces_the_saved_one(self):
        self.update()
        self.api["reef0"] = history(LAST, level=4)
        self.assertEqual(self.update()[1]["reef0"]["stress_level"], [4] * 105)

    def test_api_failure_leaves_the_file_untouched(self):
        self.update()
        before = self.output.read_bytes()
        for slug in ("reef0", "reef1", "reef2"):
            self.api[slug] = None
        with self.assertRaises(SystemExit):
            self.update()
        self.assertEqual(self.output.read_bytes(), before)

    def test_older_copy_from_the_api_is_ignored(self):
        self.update()
        before = self.output.read_bytes()
        self.api = {slug: history(LAST - timedelta(days=1)) for slug in self.api}
        self.update()
        self.assertEqual(self.output.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
