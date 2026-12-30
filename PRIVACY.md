# Privacy Policy

Personal Dashboard is a Chrome extension that replaces your new tab page. It has no accounts, no ads, and no analytics, and I don't run a server for it. Nothing about you is sent to me.

Last updated: December 28, 2026

## Your browsing history

To show your most visited sites, the extension reads the last 7 days of your Chrome browsing history using the `history` permission. It counts visits right in your browser to find the top 10. Your history is never stored by the extension, never sent anywhere, and never shared.

Site icons in that list come from Chrome itself, using the `favicon` permission.

## Places and weather

When you search for a place, the text you type (like "Tokyo" or "94612") is sent to the [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) to find matching places.

To get the weather for a place you've saved, its coordinates are sent to:

- the [National Weather Service API](https://www.weather.gov/documentation/services-web-api) for places in the US
- the [Open-Meteo Forecast API](https://open-meteo.com/en/docs) for places everywhere else

These services receive only the search text or the coordinates of places you chose, along with the basic information any website gets from your browser, like your IP address. The extension never uses your device's location. You can read [Open-Meteo's terms and privacy policy](https://open-meteo.com/en/terms) and the [National Weather Service's privacy policy](https://www.weather.gov/privacy).

## What's saved in your browser

The extension saves these in your browser's local storage so they're there next time:

- your saved places
- your °F or °C choice
- sites you've hidden from the top sites list
- recent forecasts and alerts, so opening many tabs doesn't mean many requests (forecasts are kept 30 minutes, alerts 10 minutes)

This stays on your computer. Removing the extension deletes it.

## Questions

Open an issue at [github.com/iccir919/personal-dashboard](https://github.com/iccir919/personal-dashboard/issues).
