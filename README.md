# CoralReefWatch

Interaktywny globus 3D: 214 raf koralowych i ich stres cieplny, tydzień po tygodniu przez ostatnie 2 lata.

Strona: https://kaczynskimarcin-spec.github.io/CoralReefWatch/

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

## Aktualizacja i publikacja

Zajmuje się tym `.github/workflows/dane.yml`: publikuje stronę po każdej zmianie, a raz dziennie uruchamia też `scripts/fetch_data.py`, który zapisuje nowe dane do `data/reefs.json`. Strona czyta tylko ten plik. Każdy tydzień to najnowszy pomiar z jego 7 dni. Gdy API nie odpowiada, zostają poprzednie dane.

Ręcznie: zakładka **Actions → Dane i publikacja → Run workflow**, albo na komputerze `python scripts/fetch_data.py`. Przed własnymi zmianami zrób `git pull`.

## Źródła

- Dane: https://api.coral.tsr.lol, na podstawie NOAA Coral Reef Watch.
- Zdjęcia Ziemi: NASA Blue Marble i Black Marble (NASA GIBS). Granica dnia i nocy wynika z aktualnego położenia Słońca.
- Biblioteka: globe.gl. Dźwięk sonaru: dragon-studio.
- Informacja o licencji: [NOTICE.md](NOTICE.md).

Poprzednia wersja strony (29 raf, 10 lat) jest na gałęzi `stary-globus`.
