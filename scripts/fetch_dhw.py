"""Pobiera dane DHW z NOAA Coral Reef Watch i zapisuje je do data/dhw.json.

Uruchomienie (w folderze projektu):  python scripts/fetch_dhw.py
Nie wymaga instalowania żadnych bibliotek.
"""
import json
import math
import sys
import time
import urllib.request
from calendar import monthrange
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
BASE_URL = "https://coralreefwatch.noaa.gov/product/vs/data/"
MONTHS = 120  # 10 lat
DHW_COLUMN = "DHW_from_90th_HS>1"


def download(station):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(BASE_URL + station + ".txt", timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2)


def parse(text, station):
    """Zwraca nazwę i położenie regionu oraz wartości dzienne {data: DHW}."""
    lines = [line.strip() for line in text.splitlines()]

    def after(label):
        return lines[lines.index(label) + 1]

    header = next(i for i, l in enumerate(lines) if l.startswith("YYYY MM DD"))
    column = lines[header].split().index(DHW_COLUMN)
    daily = {}
    for line in lines[header + 1:]:
        if not line:
            continue
        cells = line.split()
        day = date(int(cells[0]), int(cells[1]), int(cells[2]))
        value = float(cells[column])
        if not math.isfinite(value) or not 0 <= value < 100:
            raise ValueError(f"{station}: podejrzana wartość {value} w dniu {day}")
        daily[day] = value
    return {
        "station": after("Name:"),
        "lon": float(after("Polygon Middle Longitude:")),
        "lat": float(after("Polygon Middle Latitude:")),
        "daily": daily,
    }


def last_months(end):
    index = end.year * 12 + end.month - 1
    return [divmod(i, 12) for i in range(index - MONTHS + 1, index + 1)]


def monthly_max(daily, months, end, station):
    result = []
    for year, month0 in months:
        month = month0 + 1
        last = end.day if (year, month) == (end.year, end.month) else monthrange(year, month)[1]
        days = [date(year, month, d) for d in range(1, last + 1)]
        missing = [d for d in days if d not in daily]
        if missing:
            raise ValueError(f"{station}: brakuje {len(missing)} dni w {year}-{month:02d}")
        result.append(round(max(daily[d] for d in days), 2))
    return result


def main():
    ids = [reef["id"] for reef in json.loads((DATA / "reefs.json").read_text("utf-8"))]
    with ThreadPoolExecutor(4) as pool:
        regions = dict(zip(ids, pool.map(lambda s: parse(download(s), s), ids)))

    # Wspólny ostatni dzień, żeby wszystkie rafy pokazywały ten sam okres.
    end = min(max(r["daily"]) for r in regions.values())
    months = last_months(end)
    output = {
        "source": "NOAA Coral Reef Watch, Daily 5km Regional Virtual Stations v3.1",
        "url": "https://coralreefwatch.noaa.gov/product/vs/data.php",
        "last_day": end.isoformat(),
        "last_month_complete": end.day == monthrange(end.year, end.month)[1],
        "months": [f"{y}-{m + 1:02d}" for y, m in months],
        "reefs": {
            s: {
                "station": r["station"], "lat": r["lat"], "lon": r["lon"],
                "dhw": monthly_max(r["daily"], months, end, s),
            }
            for s, r in regions.items()
        },
    }
    (DATA / "dhw.json").write_text(json.dumps(output, ensure_ascii=False), "utf-8")
    print(f"Zapisano {len(ids)} raf, {output['months'][0]} do {end}.")
    for s, r in output["reefs"].items():
        peak = max(r["dhw"])
        print(f"  {r['station']:<34} {r['lat']:8.3f} {r['lon']:9.3f}  maks. {peak:5.2f} "
              f"({output['months'][r['dhw'].index(peak)]})  teraz {r['dhw'][-1]:.2f}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
