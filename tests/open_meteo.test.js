import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
    usesOpenMeteo, getOpenMeteoUrl, describeWeatherCode, toHourlyPeriods, toDailyPeriods
} from "../js/open_meteo.js"
import { pairDaysAndNights, getNext12Hours, getDayHours, formatHour, getWeatherEmoji } from "../js/weather_logic.js"

// A real Open-Meteo forecast for Tokyo, saved Dec 15, 2026 (Dec 16 in Tokyo)
function loadFixture(name) {
    const path = new URL(`./fixtures/${name}`, import.meta.url)
    return JSON.parse(readFileSync(path, "utf8"))
}

const tokyoData = loadFixture("open_meteo_tokyo.json")
const TOKYO = "Asia/Tokyo"
const tokyo = { city: "Tokyo", countryCode: "JP", timezone: TOKYO, latitude: 35.6895, longitude: 139.69171 }

// Moments in Tokyo time (+09:00) on Wednesday, Dec 16
const MORNING = new Date("2026-12-16T10:00:00+09:00")
const EVENING = new Date("2026-12-16T20:00:00+09:00")
const EARLY = new Date("2026-12-16T03:00:00+09:00")

// Shortcuts for reading results
const inTokyo = period => formatHour(period.startTime, TOKYO)
// Temperatures are kept exact (they're rounded when drawn), so round them here to compare
const summarize = ({ day, night }) => [day.name, night ? Math.round(night.temperature) : null, Math.round(day.temperature)]


// Which weather source

test("US places keep the weather service; everywhere else uses Open-Meteo", () => {
    assert.equal(usesOpenMeteo({ countryCode: "US" }), false)
    assert.equal(usesOpenMeteo(tokyo), true)
    // A place missing its country (shouldn't happen) stays on the weather service, as before
    assert.equal(usesOpenMeteo({}), false)
})

test("the forecast URL asks for the place, its own time zone, and exact times", () => {
    const url = new URL(getOpenMeteoUrl(tokyo))
    assert.equal(url.searchParams.get("latitude"), "35.6895")
    assert.equal(url.searchParams.get("longitude"), "139.69171")
    assert.equal(url.searchParams.get("timezone"), "auto")
    assert.equal(url.searchParams.get("timeformat"), "unixtime")
    assert.equal(url.searchParams.get("forecast_days"), "8")
})


// Weather codes

test("weather codes become the weather service's words", () => {
    assert.equal(describeWeatherCode(63, true), "Rain")
    assert.equal(describeWeatherCode(75, true), "Heavy Snow")
    assert.equal(describeWeatherCode(95, true), "Thunderstorms")
})

test("clear skies are 'Sunny' by day and 'Clear' at night, so nights never get a sun", () => {
    assert.equal(describeWeatherCode(0, true), "Sunny")
    assert.equal(describeWeatherCode(0, false), "Clear")
    assert.equal(getWeatherEmoji({ shortForecast: describeWeatherCode(0, false), isDaytime: false }), "🌙")
})

test("an unknown code falls back to 'Cloudy' instead of breaking", () => {
    assert.equal(describeWeatherCode(12345, true), "Cloudy")
})


// Hours

test("every hour of the 8 days becomes an hourly period", () => {
    const hours = toHourlyPeriods(tokyoData)
    assert.equal(hours.length, 192)
    // The first hour is midnight in Tokyo, which is 3 PM the day before in UTC
    assert.equal(hours[0].startTime, "2026-12-15T15:00:00.000Z")
    assert.equal(inTokyo(hours[0]), "12 AM")
})

test("an hour keeps the fields the dashboard uses, with the weather in words", () => {
    // 8 AM Thursday in Tokyo is the 33rd hour in the fixture (index 32):
    // 3.7°C, weather code 53, 11% chance of rain, wind 5.2 km/h from 348°
    const hour = toHourlyPeriods(tokyoData)[32]
    assert.deepEqual(hour, {
        startTime: "2026-12-16T23:00:00.000Z",
        endTime: "2026-12-17T00:00:00.000Z",
        temperature: 3.7,
        temperatureUnit: "C",
        shortForecast: "Drizzle",
        isDaytime: true,
        probabilityOfPrecipitation: { value: 11 },
        windSpeed: "5 km/h",
        windDirection: "NNW"
    })
})


// Days and nights

test("in the morning: today, tonight, then each day and its night", () => {
    const periods = toDailyPeriods(tokyoData, MORNING)
    assert.deepEqual(periods.slice(0, 4).map(p => p.name), ["Today", "Tonight", "Thursday", "Thursday Night"])
    assert.ok(periods.every((p, i) => p.isDaytime === (i % 2 === 0)))
})

test("the rows are 7 days, each with the low of the night after it", () => {
    const rows = pairDaysAndNights(toDailyPeriods(tokyoData, MORNING))
    assert.deepEqual(rows.map(summarize), [
        ["Today", 5, 9],
        ["Thursday", 5, 6],
        ["Friday", 6, 15],
        ["Saturday", 5, 9],
        ["Sunday", 0, 7],
        ["Monday", 1, 2],
        ["Tuesday", -2, 2]
    ])
})

test("in the evening the forecast starts with tonight", () => {
    const rows = pairDaysAndNights(toDailyPeriods(tokyoData, EVENING))
    assert.deepEqual(summarize(rows[0]), ["Tonight", null, 5])
    assert.equal(rows[1].day.name, "Thursday")
})

test("before 6 AM the forecast starts with the rest of the night", () => {
    const periods = toDailyPeriods(tokyoData, EARLY)
    assert.deepEqual(periods.slice(0, 3).map(p => p.name), ["Overnight", "Today", "Tonight"])
})

test("a night with rain in some of its hours shows rain, not its quiet hours", () => {
    // Thursday night has hours of drizzle among cloudy ones
    const thursdayNight = toDailyPeriods(tokyoData, MORNING).find(p => p.name === "Thursday Night")
    assert.equal(thursdayNight.shortForecast, "Light Drizzle")
})

test("Open-Meteo has no written forecasts, so the summary is empty", () => {
    assert.ok(toDailyPeriods(tokyoData, MORNING).every(p => p.detailedForecast === ""))
})


// Working with the existing hourly code

test("today's hourly stops are in Tokyo time", () => {
    const stops = getNext12Hours(toHourlyPeriods(tokyoData), MORNING)
    assert.deepEqual(stops.map(inTokyo), ["10 AM", "1 PM", "4 PM", "7 PM", "10 PM"])
})

test("a day's stops run 6 AM to 3 AM in Tokyo time", () => {
    const thursday = pairDaysAndNights(toDailyPeriods(tokyoData, MORNING))[1].day
    const stops = getDayHours(toHourlyPeriods(tokyoData), thursday.startTime)
    assert.deepEqual(stops.map(inTokyo), ["6 AM", "9 AM", "12 PM", "3 PM", "6 PM", "9 PM", "12 AM", "3 AM"])
})
