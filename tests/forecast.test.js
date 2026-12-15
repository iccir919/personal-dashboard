import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
    pairDaysAndNights, getNext12Hours, getDayHours, getHoursBetween, getWeatherEmoji,
    formatHour, formatWeekday, formatAlertEnd, getRainSoonText
} from "../js/weather_logic.js"

// Real Oakland forecasts from the weather service, saved Dec 15, 2026 around 8:15 AM
function loadFixture(name) {
    const path = new URL(`./fixtures/${name}`, import.meta.url)
    return JSON.parse(readFileSync(path, "utf8"))
}

const days = loadFixture("nws_forecast_oakland.json").properties.periods
const hours = loadFixture("nws_hourly_oakland.json").properties.periods

// Shortcuts for reading results: an hour's start, and a row's name and temperatures
const startOf = period => period.startTime
const summarize = ({ day, night }) => [day.name, night ? night.temperature : null, day.temperature]


// Pairing days with nights

test("during the day: today plus tonight, then the next 6 days, each with its night's low", () => {
    const rows = pairDaysAndNights(days)

    assert.deepEqual(rows.map(summarize), [
        ["Today", 41, 60],
        ["Wednesday", 42, 59],
        ["Thursday", 43, 59],
        ["Friday", 43, 60],
        ["Saturday", 44, 61],
        ["Sunday", 43, 62],
        ["Monday", 37, 54]
    ])
})

test("at night: the first row is just tonight, with no separate low", () => {
    // After 6 PM the forecast starts with "Tonight" instead of "Today"
    const rows = pairDaysAndNights(days.slice(1))

    assert.deepEqual(summarize(rows[0]), ["Tonight", null, 41])
    assert.equal(rows[1].day.name, "Wednesday")
})


// Today's hourly stops

test("today's stops are now, then every 3 hours", () => {
    const now = new Date("2026-12-15T08:20:00-08:00")
    assert.deepEqual(getNext12Hours(hours, now).map(startOf), [
        "2026-12-15T08:00:00-08:00",
        "2026-12-15T11:00:00-08:00",
        "2026-12-15T14:00:00-08:00",
        "2026-12-15T17:00:00-08:00",
        "2026-12-15T20:00:00-08:00"
    ])
})

test("hours already over are skipped, so 'now' is always the current hour", () => {
    // The saved forecast starts at 8 AM, but by 10:15 AM the 8 and 9 AM hours are over
    const now = new Date("2026-12-15T10:15:00-08:00")
    assert.equal(startOf(getNext12Hours(hours, now)[0]), "2026-12-15T10:00:00-08:00")
})

test("near the end of the forecast there are fewer stops instead of gaps", () => {
    // The forecast ends at 7 PM on Dec 21, so at 2 PM only now and 3 hours later fit
    const now = new Date("2026-12-21T14:30:00-08:00")
    assert.deepEqual(getNext12Hours(hours, now).map(startOf), [
        "2026-12-21T14:00:00-08:00",
        "2026-12-21T17:00:00-08:00"
    ])
})


// Another day's hourly stops

test("a day's stops run every 3 hours from 6 AM to 3 AM the next morning", () => {
    const wednesday = getDayHours(hours, "2026-12-16T06:00:00-08:00")
    assert.deepEqual(wednesday.map(startOf), [
        "2026-12-16T06:00:00-08:00",
        "2026-12-16T09:00:00-08:00",
        "2026-12-16T12:00:00-08:00",
        "2026-12-16T15:00:00-08:00",
        "2026-12-16T18:00:00-08:00",
        "2026-12-16T21:00:00-08:00",
        "2026-12-17T00:00:00-08:00",
        "2026-12-17T03:00:00-08:00"
    ])
    assert.deepEqual(wednesday.map(period => period.temperature), [41, 47, 56, 58, 49, 47, 45, 43])
})

test("the chart gets every hour between the first and last stop", () => {
    const now = new Date("2026-12-15T08:20:00-08:00")
    const stops = getNext12Hours(hours, now)
    // 8 AM to 8 PM, both included: 13 hours
    assert.equal(getHoursBetween(hours, stops[0], stops.at(-1)).length, 13)
})


// Emoji

test("two-part forecasts get two emoji with an arrow", () => {
    // Today: "Patchy Fog then Mostly Sunny"
    assert.equal(getWeatherEmoji(days[0]), '🌁<span class="weather-arrow">→</span>🌤️')
})

test("rain wins over everything but thunder and snow", () => {
    // Sunday: "Light Rain Likely"
    assert.equal(getWeatherEmoji(days[10]), "🌧️")
})

test("nights never get a sun", () => {
    // Monday Night: "Mostly Clear"
    assert.equal(getWeatherEmoji(days[13]), "🌙")
    assert.equal(getWeatherEmoji({ shortForecast: "Mostly Sunny", isDaytime: false }), "🌙")
})

test("the same emoji twice becomes one", () => {
    assert.equal(getWeatherEmoji({ shortForecast: "Sunny then Mostly Sunny", isDaytime: true }), "☀️<span class=\"weather-arrow\">→</span>🌤️")
    assert.equal(getWeatherEmoji({ shortForecast: "Rain then Showers", isDaytime: true }), "🌧️")
})


// Times in the place's own time zone

const OAKLAND = "America/Los_Angeles"
const TOKYO = "Asia/Tokyo"   // 17 hours ahead of Oakland in December

test("the same moment reads as each place's own hour", () => {
    // 3 PM in Oakland is 8 AM the next morning in Tokyo
    const moment = "2026-12-15T15:00:00-08:00"
    assert.equal(formatHour(moment, OAKLAND), "3 PM")
    assert.equal(formatHour(moment, TOKYO), "8 AM")
})

test("a row's weekday is the weekday in that place", () => {
    // 6 PM Wednesday in Oakland is already Thursday in Tokyo
    const moment = "2026-12-16T18:00:00-08:00"
    assert.equal(formatWeekday(moment, OAKLAND), "Wednesday")
    assert.equal(formatWeekday(moment, TOKYO), "Thursday")
})

test("an alert ending later today shows just the time", () => {
    const now = new Date("2026-12-15T09:00:00-08:00")
    assert.equal(formatAlertEnd("2026-12-15T18:00:00-08:00", now, OAKLAND), "6:00 PM")
})

test("an alert ending another day shows the weekday too", () => {
    const now = new Date("2026-12-15T09:00:00-08:00")
    assert.equal(formatAlertEnd("2026-12-17T14:00:00-08:00", now, OAKLAND), "Thu 2:00 PM")
})

test("'today' for an alert means today in that place", () => {
    // 9 AM Tuesday in Oakland is 2 AM Wednesday in Tokyo.
    // An alert ending 6 PM Tuesday Oakland time ends 11 AM Wednesday in Tokyo: later the same day there.
    const now = new Date("2026-12-15T09:00:00-08:00")
    assert.equal(formatAlertEnd("2026-12-15T18:00:00-08:00", now, TOKYO), "11:00 AM")
})

test("rain soon uses the place's hours", () => {
    // Made-up rain starting 3 hours after "now", the same moment in both places
    const now = new Date("2026-12-15T09:00:00-08:00")
    const rainy = hours.map(period => ({
        ...period,
        probabilityOfPrecipitation: { value: period.startTime === "2026-12-15T12:00:00-08:00" ? 80 : 0 }
    }))
    assert.equal(getRainSoonText(rainy, now, OAKLAND), "🌧️ Rain likely around 12 PM")
    assert.equal(getRainSoonText(rainy, now, TOKYO), "🌧️ Rain likely around 5 AM")
})

test("without a time zone, times use the computer's (Pacific while testing)", () => {
    // Every saved place has a time zone, but if one were ever missing, times would still show
    assert.equal(formatHour("2026-12-15T15:00:00-08:00", undefined), "3 PM")
})