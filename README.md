<div align="center">

<img src="favicon.svg" width="64" alt="">

# CoralReefWatch

**Interaktywny globus 3D: stres cieplny 214 raf koralowych, tydzień po tygodniu.**

### [🌍 Otwórz stronę](https://kaczynskimarcin-spec.github.io/CoralReefWatch/)

<img src="docs/globus.webp" alt="Globus z punktami raf w kolorach poziomu stresu">

</div>

## Funkcje

| 🪸 Szczegóły rafy | 🔥 Heatmapa |
|:---:|:---:|
| <img src="docs/rafa.webp" alt="Okienko z danymi wybranej rafy"> | <img src="docs/heatmapa.webp" alt="Heatmapa stresu cieplnego"> |
| Temperatura, próg bielenia i poziom stresu | Gdzie stres się skupia (kolory liczone osobno dla każdego tygodnia) |
| **⏯️ Suwak czasu** | **📱 Telefon** |
| <img src="docs/suwak.webp" alt="Suwak ustawiony na wrzesień 2026, widok na Karaiby"> | <img src="docs/telefon.webp" alt="Trzy widoki strony na telefonie"> |
| 2 lata danych, z przyciskiem play | Działa też na małym ekranie |

## Poziomy stresu

🟢 No Stress · 🟡 Watch · 🟠 Warning · 🔴 Alert 1 · 🩷 Alert 2–5 · ⚪ brak danych

> Poziom oznacza **ryzyko, a nie potwierdzone bielenie**.

## Uruchomienie

```bash
python -m http.server 8000
```

Potem otwórz http://localhost:8000. Samo kliknięcie `index.html` nie wystarczy.

<details>
<summary><b>Aktualizacja danych</b></summary>
<br>

GitHub raz dziennie pobiera dane i zapisuje je w `data/reefs.json`. Gdy API nie odpowiada, zostają poprzednie.

Ręcznie: **Actions → Aktualizacja danych → Run workflow** albo `python scripts/fetch_data.py`. Przed własnymi zmianami zrób `git pull`.

Poprzednia wersja strony (29 raf, 10 lat) jest na gałęzi `stary-globus`.

</details>

## Źródła

- **Dane:** [api.coral.tsr.lol](https://api.coral.tsr.lol), na podstawie NOAA Coral Reef Watch
- **Globus:** na podstawie [ReefWatch](https://github.com/lecodyy/ReefWatch) (FullyHacks 2026, licencja MIT według README oryginału). Autorzy: Cody Le, Tom Thach, Richard i makardric
- **Biblioteki:** [globe.gl](https://globe.gl) i [three.js](https://threejs.org)
