# Personal Dashboard

A Chrome extension that replaces the new tab page with a personal dashboard: weather for places anywhere in the world, the moon, a clock, and the sites you visit most.

Started as practice for async JavaScript during Scrimba's Frontend Career Path, and now my everyday new tab.

**[Try the live demo](https://iccir919.github.io/personal-dashboard/)**. The demo runs as a regular web page, so it shows sample top sites instead of your browsing history.

## Features

- **Weather anywhere**: a 7 day forecast with emoji, chance of rain, and wind speed and direction. Click any day to see its hours on a temperature chart.
- **Weather alerts** for US places, like wind advisories and beach hazards
- **Rain soon**: a heads up when rain is likely in the next few hours
- **Saved places**: search by city or ZIP code ("Tokyo", "Paris, France", "Danville, CA", "94612") and switch between places with one click
- **°F or °C**: one click switches temperature and wind (mph or km/h). It starts from your browser's language and remembers your choice.
- **Local times**: a place in another time zone shows its forecast, sunrise and sunset in its own time, with its current time under the clock ("Tokyo · 1:35 PM Wednesday")
- **Moon**: today's phase drawn as a little moon, a timeline of recent and upcoming phases, sunrise and sunset, and moonrise and moonset on hover
- **Clock** with the date, updated every second
- **Top sites**: your 10 most visited sites from the last 7 days. Hide any site with its ✕.
- **Background** that follows your time of day: warm at dawn and dusk, bright during the day, deep blues at night
- **Stays fresh**: data refreshes when you come back to the tab, and every 30 minutes while it's open
- **Works on any screen size**, from a wide monitor down to a narrow window

## Install

This extension isn't on the Chrome Web Store yet. Load it yourself:

1. On this page, click **Code** → **Download ZIP**, then unzip it. (Or clone the repo.)
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the unzipped folder.
5. Open a new tab and search for your city.

To update later, download the new version, replace the folder, and click the reload icon on the extension's card in `chrome://extensions`.

## Permissions

| Permission | Why |
| --- | --- |
| `history` | Reads the last 7 days of browsing history to find your most visited sites. This stays in your browser and is never sent anywhere. |
| `favicon` | Shows each site's icon next to it in the top sites list. |

## Data sources

All free, with no API keys or accounts needed:

- [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api): place search by city or ZIP code, with each place's coordinates and time zone
- [National Weather Service API](https://www.weather.gov/documentation/services-web-api): forecasts and alerts for US places
- [Open-Meteo Forecast API](https://open-meteo.com/en/docs): forecasts for places outside the US
- [SunCalc](https://github.com/mourner/suncalc): moon phase, sunrise and sunset, moonrise and moonset, calculated in the browser (no API)
- [DuckDuckGo icons](https://duckduckgo.com): site icons on the live demo only

The weather service writes better US forecasts (with written summaries and alerts), so US places use it, and everywhere else uses Open-Meteo. Both are turned into the same shape before they're drawn, so the rest of the dashboard doesn't know which one a forecast came from.

Responses are cached in your browser (forecasts for 30 minutes, alerts for 10), so opening lots of tabs doesn't mean lots of requests.

## Tests

The logic that doesn't touch the page (forecasts, units, time zones, moon phases, place search) has tests, using Node's built-in test runner. With Node 20 or newer:

```
npm test
```

No packages to install. The tests use real API responses saved in `tests/fixtures`, so they run offline and give the same results every time. They also run on Pacific time (set in `package.json`), so times come out the same on any computer.

## Files

```
personal_dashboard/
├── manifest.json          extension settings and permissions
├── package.json           the test command
├── index.html             page layout
├── index.css              styles
├── icons/                 extension icons (16, 32, 48 and 128 px)
├── js/
│   ├── main.js            starts everything and handles refreshing
│   ├── cache.js           save and load from localStorage
│   ├── background.js      time-of-day gradient
│   ├── time_of_day.js     dawn, day, dusk or night, from your own place's sun
│   ├── clock.js           time and date, plus the place's time when it's elsewhere
│   ├── time_zone.js       time zone helpers
│   ├── top_sites.js       most visited sites (sample sites on the demo)
│   ├── moon.js            draws the moon, timeline, sunrise and sunset
│   ├── moon_math.js       moon phase names, timing and shapes
│   ├── suncalc.js         SunCalc library (BSD license)
│   ├── location.js        place search and saved places
│   ├── location_logic.js  search results and saved place details
│   ├── weather.js         draws the daily and hourly forecast
│   ├── weather_logic.js   forecast rows, hours, rain soon, alerts
│   ├── weather_alerts.js  weather alerts (US)
│   ├── open_meteo.js      turns Open-Meteo forecasts into the weather service's shape
│   └── units.js           °F and °C, mph and km/h
└── tests/
    ├── fixtures/          saved API responses
    └── *.test.js          the tests
```