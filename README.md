# Stres cieplny raf koralowych

Interaktywny globus: które z 29 znanych raf są zagrożone bieleniem i jak to się zmieniało przez 10 lat.

Na podstronie `globe/` jest drugi globus: 214 raf tydzień po tygodniu przez ostatnie 2 lata, po angielsku.

## Uruchomienie u siebie

W terminalu, w folderze projektu:

    python -m http.server 8000

Potem otwórz w przeglądarce http://localhost:8000. Samo kliknięcie `index.html` nie wystarczy, bo przeglądarka zablokuje wczytanie danych.

## Aktualizacja danych

Dzieje się sama: GitHub codziennie wieczorem uruchamia `.github/workflows/dane.yml`, pobiera dane z NOAA i publikuje stronę. Przebieg widać w zakładce **Actions**, tam też można uruchomić ją ręcznie (Run workflow). Gdy NOAA nie odpowiada, zostają poprzednie dane. Podstronę `globe/` tak samo odświeża `.github/workflows/globe.yml`.

Ręcznie na komputerze:

    python scripts/fetch_dhw.py
    python scripts/fetch_globe.py

Skrypt nie wymaga instalowania bibliotek. Przed własnymi zmianami zrób `git pull`, bo automat zapisuje dane w repozytorium.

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
- „Spokój od progu 8” to czas od ostatniego miesiąca, w którym DHW regionu wyniosło co najmniej 8. Dane na stronie obejmują 10 lat, więc wcześniejszych przekroczeń nie widać. Przekroczenie progu nie oznacza, że bielenie na pewno wystąpiło.
- „Co najmniej 9–12 lat” na odbudowę pochodzi z badania raf Palau. W innych miejscach może to trwać krócej lub dłużej.

## Źródła

- Dane: NOAA Coral Reef Watch, Version 3.1 Daily 5km Satellite Regional Virtual Station Time Series Data (produkt eksperymentalny). College Park, Maryland, USA: NOAA Coral Reef Watch. https://coralreefwatch.noaa.gov/product/vs/data.php
- Zdjęcia z bliska: Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0. **Tylko użytek niekomercyjny.**
- Zdjęcia z daleka: NASA Blue Marble Next Generation, grudzień 2004 (kafelki w `data/earth`), a przy zbliżaniu NASA GIBS. https://earthdata.nasa.gov/gibs
- Globus: MapLibre GL JS (licencja BSD-3-Clause).
- Opisy raf w `data/reefs.json` są napisane dla tego projektu, nie pochodzą z NOAA.
- Podstrona `globe/`: przerobiony projekt ReefWatch (FullyHacks 2026), autorzy: Cody Le, Tom Thach, Richard i makardric. README oryginału podaje licencję MIT. https://github.com/lecodyy/ReefWatch Dane: https://api.coral.tsr.lol (na podstawie NOAA Coral Reef Watch). Biblioteki: globe.gl i three.js.
- Czas odbudowy: Gouezo i in. (2019), Proceedings of the Royal Society B. https://pmc.ncbi.nlm.nih.gov/articles/PMC6408889/
