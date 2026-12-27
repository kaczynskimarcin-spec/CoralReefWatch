"""Pobiera z NOAA światową siatkę DHW i zapisuje mgiełkę ciepła: data/heat/RRRR-MM.png.

Uruchom PO fetch_dhw.py (stąd bierze listę miesięcy). Wymaga: h5py, numpy, pillow.
Gotowe miesiące pomija, więc kolejne uruchomienia są szybkie.

Obraz jest szary: jasność = DHW * 6. Rozdzielczość to 0,25 stopnia (ok. 25 km),
rzut Mercatora, szerokość geograficzna od -41 do 41 stopni.
"""
import io
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import h5py
import numpy as np
from PIL import Image

DATA = Path(__file__).resolve().parent.parent / "data"
BASE = "https://www.star.nesdis.noaa.gov/pub/socd/mecb/crw/data/5km/v3.1_op/nc/v1.0/"
SCALE = 6
WIDTH, HEIGHT = 1440, 360


def read_grid(url):
    """Zwraca siatkę DHW 3600 x 7200 (od północy); ląd i braki mają wartość ujemną."""
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                raw = response.read()
            with h5py.File(io.BytesIO(raw)) as f:
                assert f["lat"][0] > 0 and f["lon"][0] < 0, "nieoczekiwany układ siatki"
                return f["degree_heating_week"][0]  # setne części DHW
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2)


def to_image(grid):
    # Średnia z pól morskich w blokach 5 x 5 (5 km -> 25 km).
    blocks = grid.reshape(720, 5, 1440, 5)
    sea = blocks >= 0
    count = sea.sum(axis=(1, 3))
    values = np.where(sea, blocks, 0).sum(axis=(1, 3), dtype=np.float64) / 100 / np.maximum(count, 1)
    known = count > 0
    # Rozciągamy morze o 3 pola w głąb lądu, żeby kolor nie gasł przy brzegu.
    # Strona i tak rysuje ląd na wierzchu.
    for _ in range(3):
        total, n = np.zeros_like(values), np.zeros_like(values)
        padded_v = np.pad(np.pad(values * known, ((0, 0), (1, 1)), "wrap"), ((1, 1), (0, 0)))
        padded_k = np.pad(np.pad(known, ((0, 0), (1, 1)), "wrap"), ((1, 1), (0, 0)))
        for dy in range(3):
            for dx in range(3):
                total += padded_v[dy:dy + 720, dx:dx + 1440]
                n += padded_k[dy:dy + 720, dx:dx + 1440]
        grow = ~known & (n > 0)
        values[grow] = total[grow] / n[grow]
        known |= grow
    # Wiersze: szerokość geograficzna -> Mercator.
    y = (HEIGHT / 2 - np.arange(HEIGHT) - 0.5) * 2 * np.pi / WIDTH
    row = (90 - np.degrees(np.arctan(np.sinh(y)))) / 0.25 - 0.5
    top = np.floor(row).astype(int)
    part = (row - top)[:, None]
    values = values[top] * (1 - part) + values[top + 1] * part
    return Image.fromarray(np.minimum(np.round(values * SCALE), 255).astype(np.uint8))


def build(month, last_day):
    path = DATA / "heat" / f"{month}.png"
    year = month[:4]
    if last_day is None:
        if path.exists():
            return
        grid = read_grid(f"{BASE}monthly/{year}/ct5km_dhw-max_v3.1_{month.replace('-', '')}.nc")
    else:  # miesiąc niepełny: maksimum z plików dziennych
        urls = [f"{BASE}daily/dhw/{year}/ct5km_dhw_v3.1_{month.replace('-', '')}{d:02d}.nc"
                for d in range(1, last_day + 1)]
        grid = read_grid(urls[0])
        for url in urls[1:]:
            grid = np.maximum(grid, read_grid(url))
    to_image(grid).save(path, optimize=True)


def main():
    data = json.loads((DATA / "dhw.json").read_text("utf-8"))
    (DATA / "heat").mkdir(exist_ok=True)
    months = data["months"]
    jobs = [(m, None) for m in months]
    if not data["last_month_complete"]:
        jobs[-1] = (months[-1], int(data["last_day"][-2:]))
    with ThreadPoolExecutor(4) as pool:
        for i, _ in enumerate(pool.map(lambda job: build(*job), reversed(jobs)), 1):
            print(f"\r{i}/{len(jobs)}", end="", flush=True)
    for old in (DATA / "heat").glob("*.png"):
        if old.stem not in months:
            old.unlink()
    print(" gotowe")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
