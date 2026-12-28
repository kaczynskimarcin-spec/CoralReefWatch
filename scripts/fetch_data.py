"""Downloads two years of weekly reef data from api.coral.tsr.lol into data/reefs.json.

Standard library only. If the API is down or answers with too little data,
the script stops with an error and the previous file stays untouched.
If only some readings are missing, the ones saved earlier are kept.
"""
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

API = "https://api.coral.tsr.lol"
OUTPUT = Path(__file__).resolve().parent.parent / "data" / "reefs.json"
WEEKS = 105  # two years, counting both ends
DAYS = WEEKS * 7 + 14  # small reserve for stations that report late
READINGS = ("stress_level", "sst_max", "dhw")
MAX_FAILED = 0.1  # more failed stations than this means an API problem


def get(path):
    request = urllib.request.Request(API + path, headers={"User-Agent": "CoralReefWatch data updater"})
    for wait in (2, 5, 15, None):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return json.load(response)
        except (OSError, ValueError):
            if wait is None:
                raise
            time.sleep(wait)


def observations(station):
    """Daily observations by date, or None if this station could not be downloaded."""
    try:
        data = get(f"/stations/{station['slug']}?limit={DAYS}")["data"]
        return {row["date"]: row for row in data}
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f"{station['slug']}: {error}", file=sys.stderr)
        return None


def saved_observations(saved):
    """Readings from the previous file: {station: {date: reading}}, each under its real date."""
    result = {}
    for station in saved["stations"]:
        ages = station.get("days_old") or [0] * len(saved["weeks"])
        result[station["slug"]] = {
            (date.fromisoformat(end) - timedelta(days=age)).isoformat(): {key: station[key][i] for key in READINGS}
            for i, (end, age) in enumerate(zip(saved["weeks"], ages))
            if station["stress_level"][i] is not None
        }
    return result


def merge(earlier, downloaded):
    """New readings win. An earlier one stays only where the API has none."""
    fresh = {day: row for day, row in (downloaded or {}).items() if row.get("stress_level") is not None}
    return {**earlier, **fresh}


def weekly(days, week_ends):
    """Newest observation from each 7-day week. A week without any stays null."""
    result = {key: [] for key in READINGS}
    ages = []  # days between the observation and the end of its week
    for end in week_ends:
        week = ((back, days.get((end - timedelta(days=back)).isoformat())) for back in range(7))
        age, row = next(((back, r) for back, r in week if r and r.get("stress_level") is not None), (0, {}))
        ages.append(age)
        for key, values in result.items():
            values.append(row.get(key))
    if any(ages):
        result["days_old"] = ages
    return result


def main():
    stations = get("/stations")
    if not stations:
        sys.exit("The API returned no stations, keeping the old file.")
    with ThreadPoolExecutor(4) as pool:
        downloaded = list(pool.map(observations, stations))

    failed = sum(not days for days in downloaded)
    if failed > len(stations) * MAX_FAILED:
        sys.exit(f"No data for {failed} of {len(stations)} stations, keeping the old file.")

    newest = max(date.fromisoformat(day) for days in downloaded if days for day in days)
    # The API sometimes answers with an older copy; never go back in time
    earlier = {}
    if OUTPUT.exists():
        saved = json.loads(OUTPUT.read_text(encoding="utf-8"))
        if newest.isoformat() < saved["weeks"][-1]:
            print(f"The API has data to {newest}, but the file already has {saved['weeks'][-1]}, keeping it.")
            return
        earlier = saved_observations(saved)
    week_ends = [newest - timedelta(weeks=back) for back in reversed(range(WEEKS))]
    fields = ("slug", "name", "latitude", "longitude", "region", "subregion", "bleaching_threshold")
    result = {
        "source": API,
        "weeks": [end.isoformat() for end in week_ends],
        "stations": [
            {**{key: station[key] for key in fields}, **weekly(merge(earlier.get(station["slug"], {}), days), week_ends)}
            for station, days in zip(stations, downloaded)
        ],
    }
    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(stations)} stations, {failed} not answering, weeks {week_ends[0]} to {newest}")


if __name__ == "__main__":
    main()
