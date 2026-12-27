# Stres cieplny raf koralowych

Interaktywny globus: które z 28 znanych raf są zagrożone bieleniem i jak to się zmieniało przez 10 lat.

## Uruchomienie u siebie

W terminalu, w folderze projektu:

    python -m http.server 8000

Potem otwórz w przeglądarce http://localhost:8000. Samo kliknięcie `index.html` nie wystarczy, bo przeglądarka zablokuje wczytanie danych.

## Odświeżenie danych

    python scripts/fetch_dhw.py

Skrypt pobiera najnowsze dane z NOAA i nadpisuje `data/dhw.json`. Trwa to około pół minuty i nie wymaga instalowania bibliotek.

## Publikacja na GitHub Pages

1. Na https://github.com/new utwórz puste, publiczne repozytorium `CoralReef-Watch` (bez README).
2. W terminalu, w folderze projektu, wpisz (podstaw swoją nazwę użytkownika):

       git remote add origin https://github.com/TWOJA-NAZWA/CoralReef-Watch.git
       git push -u origin main

3. W repozytorium: Settings → Pages → Source: „Deploy from a branch”, gałąź `main`, folder `/ (root)`, Save.
4. Po kilku minutach strona będzie pod adresem `https://TWOJA-NAZWA.github.io/CoralReef-Watch/`.

## Co pokazują dane

- DHW (Degree Heating Weeks) to ciepło nagromadzone w ostatnich 12 tygodniach, w °C-tygodniach. Od 4 rośnie ryzyko bielenia, od 8 jest ono wysokie. To **ryzyko, a nie potwierdzone bielenie**.
- Każdy miesiąc to najwyższa dzienna wartość w tym miesiącu. Ostatni miesiąc może być niepełny.
- Wartość dotyczy całego regionu rafy. NOAA liczy ją z 90. percentyla stresu cieplnego, więc opisuje mocniej nagrzaną część regionu i może być wyższa niż w pojedynczym miejscu.
- Punkt na globusie to znana rafa z tego regionu. Liczba w panelu dotyczy całego regionu.
- Mgiełka jest **poglądowa**: jej kolor wynika z prawdziwego DHW rafy, ale kształt i zasięg są tylko ozdobą, a nie pomiarem.

## Źródła

- Dane: NOAA Coral Reef Watch, Version 3.1 Daily 5km Satellite Regional Virtual Station Time Series Data (produkt eksperymentalny). College Park, Maryland, USA: NOAA Coral Reef Watch. https://coralreefwatch.noaa.gov/product/vs/data.php
- Zdjęcia z bliska: Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0. **Tylko użytek niekomercyjny.**
- Zdjęcia z daleka: NASA GIBS, Blue Marble. https://earthdata.nasa.gov/gibs
- Globus: MapLibre GL JS (licencja BSD-3-Clause).
- Opisy raf w `data/reefs.json` są napisane dla tego projektu, nie pochodzą z NOAA.
