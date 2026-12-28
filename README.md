# CoralReefWatch

I wanted to see how long the water around coral reefs stays above the local bleaching threshold. Pick one of 214 stations on the globe and follow two years of readings, week by week.

[Explore the map](https://kaczynskimarcin-spec.github.io/CoralReefWatch/)

![Heat stress around Indonesia and northern Australia](docs/screenshots/globe.png)

## Eight weeks off the coast of Egypt

| Egypt, 23 August 2025 | Egypt, 18 October 2025 |
| :---: | :---: |
| ![Bleaching Alert Level 3](docs/screenshots/aug.png) | ![No current heat stress](docs/screenshots/oct.png) |
| 32.02 °C · Alert 3 | 29.98 °C · No Stress |

By October, the water had cooled by about 2 °C and the dot on the map was green again. Had the reef recovered? Temperature readings alone can’t tell us.

## Development

The project started from ReefWatch (see [credits](NOTICE.md)). Since then it has gained:

- two years of weekly history with a time slider, refreshed every day by GitHub Actions
- a heatmap calculated in the browser, replacing the library version that leaked memory
- 8K Earth images with day and night following the real Sun
- layouts for phones, upright and sideways

If the API fails, the last saved readings stay. Weeks with no reading are shown as “No Data”, never filled in.

```
python -m http.server              # open http://localhost:8000
python -m unittest discover tests  # test the data script
python scripts/fetch_data.py       # download fresh data
```

Data from NOAA Coral Reef Watch via the [Coral API](https://api.coral.tsr.lol). [Code credits and license](NOTICE.md)
