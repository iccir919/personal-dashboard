import { test } from "node:test"
import assert from "node:assert/strict"
import { getRainSoonText } from "../js/weather_logic.js"

// These tests hand getRainSoonText a made-up hourly forecast and a made-up "now",
// then check the line it decides to show. No internet, no real weather.


// Helpers for making fake forecasts

// "Now" for every test: Dec 5, 2026 at 11:00 AM Pacific
const NOW = new Date("2026-12-05T11:00:00-08:00")
const HOUR_MS = 60 * 60 * 1000

// Builds one fake hour per chance of rain, starting at NOW.
// makeHours([10, 60]) gives 11 AM with a 10% chance and 12 PM with 60%.
// Only the fields getRainSoonText reads are included.
function makeHours(chances, shortForecast = "Rain Showers") {
    return chances.map((chance, index) => {
        const start = NOW.getTime() + index * HOUR_MS
        return {
            startTime: new Date(start).toISOString(),
            endTime: new Date(start + HOUR_MS).toISOString(),
            shortForecast,
            probabilityOfPrecipitation: { value: chance }
        }
    })
}


// No rain

test("shows nothing when no hour reaches 50%", () => {
    const hours = makeHours([10, 20, 30, 49, 10, 0])
    assert.equal(getRainSoonText(hours, NOW), "")
})

test("treats a missing chance of rain as no rain", () => {
    // The weather service sometimes sends null instead of a number
    const hours = makeHours([null, null, null])
    assert.equal(getRainSoonText(hours, NOW), "")
})

test("ignores rain more than 12 hours away", () => {
    // 12 dry hours, then rain at the 13th
    const hours = makeHours([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 90])
    assert.equal(getRainSoonText(hours, NOW), "")
})


// Rain later

test("says when rain starts later today", () => {
    // 11 AM 10%, 12 PM 20%, 1 PM 60%: rain likely from 1 PM
    const hours = makeHours([10, 20, 60, 80])
    assert.equal(getRainSoonText(hours, NOW), "🌧️ Rain likely around 1 PM")
})

test("exactly 50% counts as likely", () => {
    // The edge of the rule: 50 is "at least 50"
    const hours = makeHours([0, 50])
    assert.equal(getRainSoonText(hours, NOW), "🌧️ Rain likely around 12 PM")
})

test("uses snow wording when the forecast says snow", () => {
    const hours = makeHours([0, 0, 70], "Chance Snow Showers")
    assert.equal(getRainSoonText(hours, NOW), "❄️ Snow likely around 1 PM")
})


// Raining now

test("says when rain that's happening now should stop", () => {
    // Wet at 11 AM and 12 PM, dry from 1 PM
    const hours = makeHours([90, 80, 30, 10])
    assert.equal(getRainSoonText(hours, NOW), "🌧️ Rain likely until 1 PM")
})

test("says 'for the next 12 hours' when it never lets up", () => {
    const hours = makeHours([85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85])
    assert.equal(getRainSoonText(hours, NOW), "🌧️ Rain likely for the next 12 hours")
})


// Hours that have already passed

test("skips hours that are already over", () => {
    // The forecast was saved at 9 AM, so it starts with 9 and 10 AM, which were rainy.
    // At 11 AM those are in the past and shouldn't count.
    const savedAtNine = makeHours([90, 90, 0, 0]).map(hour => ({
        ...hour,
        startTime: new Date(new Date(hour.startTime).getTime() - 2 * HOUR_MS).toISOString(),
        endTime: new Date(new Date(hour.endTime).getTime() - 2 * HOUR_MS).toISOString()
    }))
    assert.equal(getRainSoonText(savedAtNine, NOW), "")
})