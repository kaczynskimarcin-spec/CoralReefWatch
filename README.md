# Stres cieplny raf koralowych

Interaktywny globus z mgiełką ciepła: które z 28 znanych raf są zagrożone bieleniem i jak to się zmieniało przez 10 lat.

## Uruchomienie u siebie

W terminalu, w folderze projektu:

    python -m http.server 8000

Potem otwórz w przeglądarce http://localhost:8000. Samo kliknięcie `index.html` nie wystarczy, bo przeglądarka zablokuje wczytanie danych.

## Odświeżenie danych

Jednorazowe przygotowanie:

    python -m venv .venv
    .venv\Scripts\python -m pip install h5py numpy pillow

Potem za każdym razem:

    .venv\Scripts\python scripts/fetch_dhw.py
    .venv\Scripts\python scripts/fetch_heat.py

Pierwszy skrypt pobiera wartości dla raf, drugi mgiełkę ciepła (za pierwszym razem ok. 1 GB, zapisuje z tego ok. 10 MB).

## Publikacja na GitHub Pages

1. Na https://github.com/new utwórz puste, publiczne repozytorium `reef-watch` (bez README).
2. W terminalu, w folderze projektu, wpisz (podstaw swoją nazwę użytkownika):

       git remote add origin https://github.com/TWOJA-NAZWA/reef-watch.git
       git push -u origin main

3. W repozytorium: Settings → Pages → Source: „Deploy from a branch”, gałąź `main`, folder `/ (root)`, Save.
4. Po kilku minutach strona będzie pod adresem `https://TWOJA-NAZWA.github.io/reef-watch/`.

## Co pokazują dane

- DHW (Degree Heating Weeks) to ciepło nagromadzone w ostatnich 12 tygodniach, w °C-tygodniach. Od 4 rośnie ryzyko bielenia, od 8 jest ono wysokie. To **ryzyko, a nie potwierdzone bielenie**.
- Każdy miesiąc to najwyższa dzienna wartość w tym miesiącu. Ostatni miesiąc może być niepełny.
- Wartość dotyczy całego regionu rafy. NOAA liczy ją z 90. percentyla stresu cieplnego, więc opisuje mocniej nagrzaną część regionu i może być wyższa niż w pojedynczym miejscu.
- Punkt na globusie to znana rafa z tego regionu, wybrana jako widok. Liczba w panelu dotyczy całego regionu.
- Mgiełka to światowa siatka DHW z NOAA, uśredniona do ok. 25 km i lekko wygładzona. Pokazuje średnią z okolicy, więc może mieć inny kolor niż punkt rafy, liczony z najcieplejszej części regionu.

## Źródła

- Dane: NOAA Coral Reef Watch, Version 3.1 Daily 5km Satellite Regional Virtual Station Time Series Data (produkt eksperymentalny). College Park, Maryland, USA: NOAA Coral Reef Watch. https://coralreefwatch.noaa.gov/product/vs/data.php
- Mgiełka ciepła: NOAA Coral Reef Watch, Version 3.1 Daily Global 5km Degree Heating Week (maksima miesięczne).
- Zdjęcia z bliska: Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0. **Tylko użytek niekomercyjny.**
- Zdjęcia z daleka: NASA GIBS, Blue Marble. https://earthdata.nasa.gov/gibs
- Globus: MapLibre GL JS (licencja BSD-3-Clause).
- Opisy raf w `data/reefs.json` są napisane dla tego projektu, nie pochodzą z NOAA.
