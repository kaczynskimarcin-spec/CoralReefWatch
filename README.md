# CoralReef Watch

Interaktywny globus 3D: 214 raf koralowych i ich stres cieplny, tydzień po tygodniu przez ostatnie 2 lata.

Strona: https://kaczynskimarcin-spec.github.io/CoralReef-Watch/

## Co jest na stronie

- **Stations:** każdy punkt to rafa, a kolor pokazuje poziom stresu.
- **Heatmap:** mgiełka stresu. Po najechaniu myszką lub dotknięciu widać najbliższą rafę. Kolory są liczone osobno dla każdego tygodnia, więc czerwień w dwóch tygodniach nie oznacza tej samej wartości.
- **Suwak z przyciskiem play:** 105 tygodni.

| Kolor | Poziom NOAA |
|---|---|
| zielony | No Stress |
| żółty | Bleaching Watch |
| pomarańczowy | Bleaching Warning |
| czerwony | Bleaching Alert 1 |
| różowy | Bleaching Alert 2–5 |
| szary | brak danych |

Poziom oznacza **ryzyko, a nie potwierdzone bielenie**.

## Uruchomienie u siebie

    python -m http.server 8000

Potem otwórz http://localhost:8000. Samo kliknięcie `index.html` nie wystarczy.

## Aktualizacja danych

Raz dziennie GitHub uruchamia `.github/workflows/dane.yml`, a ten `scripts/fetch_data.py`, który zapisuje `data/reefs.json`. Strona czyta tylko ten plik. Każdy tydzień to najnowszy pomiar z jego 7 dni. Gdy API nie odpowiada, zostają poprzednie dane.

Ręcznie: zakładka **Actions → Aktualizacja danych → Run workflow**, albo na komputerze `python scripts/fetch_data.py`. Przed własnymi zmianami zrób `git pull`.

## Źródła i autorzy

- Globus powstał na podstawie projektu ReefWatch (FullyHacks 2026), autorzy: Cody Le, Tom Thach, Richard i makardric. README oryginału podaje licencję MIT. https://github.com/lecodyy/ReefWatch
- Dane: https://api.coral.tsr.lol, na podstawie NOAA Coral Reef Watch.
- Biblioteki: globe.gl i three.js.

Poprzednia wersja strony (29 raf, 10 lat) jest na gałęzi `stary-globus`.
