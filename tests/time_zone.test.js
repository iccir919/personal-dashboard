import { test } from "node:test"
import assert from "node:assert/strict"
import { getUtcOffset, formatTime, isSameDay } from "../js/time_zone.js"
import { getTimes } from "../js/suncalc.js"

// One fixed moment for every test: 8:35 PM Tuesday, Dec 15 in Oakland,
// which is already 1:35 PM Wednesday in Tokyo and 1:35 AM Wednesday in Goiânia
const NOW = new Date("2026-12-16T04:35:00Z")
const SUMMER = new Date("2026-07-01T12:00:00Z")

const TOKYO = { latitude: 35.6895, longitude: 139.69171, timeZone: "Asia/Tokyo" }
const GOIANIA = { latitude: -16.67861, longitude: -49.25389, timeZone: "America/Sao_Paulo" }
const OAKLAND = { latitude: 37.80437, longitude: -122.2708, timeZone: "America/Los_Angeles" }


// How far ahead of UTC

test("a time zone's offset is in minutes ahead of UTC", () => {
    assert.equal(getUtcOffset(NOW, "Asia/Tokyo"), 540)          // +9 hours
    assert.equal(getUtcOffset(NOW, "America/Sao_Paulo"), -180)  // -3 hours
    assert.equal(getUtcOffset(NOW, "UTC"), 0)
})

test("half-hour time zones work", () => {
    assert.equal(getUtcOffset(NOW, "Asia/Kolkata"), 330)        // +5:30
})

test("daylight saving time changes the offset", () => {
    assert.equal(getUtcOffset(NOW, "America/Los_Angeles"), -480)    // winter: -8 hours
    assert.equal(getUtcOffset(SUMMER, "America/Los_Angeles"), -420) // summer: -7 hours
})

test("with no time zone, it uses the computer's (Pacific, set in package.json)", () => {
    assert.equal(getUtcOffset(NOW, undefined), -480)
})


// Formatting

test("a moment reads as the time in the place", () => {
    assert.equal(formatTime(NOW, "Asia/Tokyo"), "1:35 PM")
    assert.equal(formatTime(NOW, "America/Sao_Paulo"), "1:35 AM")
    assert.equal(formatTime(NOW, "America/Los_Angeles"), "8:35 PM")
})

test("a missing time (the sun never rises near the poles) reads N/A", () => {
    assert.equal(formatTime(undefined, "Asia/Tokyo"), "N/A")
})

test("the same moment can be different days in different places", () => {
    // 6 AM Tuesday in Oakland is still 11 PM Tuesday in Tokyo
    const tuesdayMorning = new Date("2026-12-15T06:00:00-08:00")
    assert.equal(isSameDay(NOW, tuesdayMorning, "America/Los_Angeles"), true)  // both Tuesday in Oakland
    assert.equal(isSameDay(NOW, tuesdayMorning, "Asia/Tokyo"), false)          // Wednesday vs Tuesday in Tokyo
})


// Sunrise and sunset, the way moon.js asks SunCalc for them

function sunFor(place) {
    const sun = getTimes(NOW, place.latitude, place.longitude, 0, getUtcOffset(NOW, place.timeZone))
    return {
        sunrise: formatTime(sun.sunrise, place.timeZone),
        sunset: formatTime(sun.sunset, place.timeZone),
        sameDay: isSameDay(sun.sunrise, NOW, place.timeZone)
    }
}

test("Goiânia's sunrise is in Goiânia time, and Wednesday's, since it's Wednesday there", () => {
    // Before this change it read "12:38 AM": Goiânia's sunrise in Oakland time
    assert.deepEqual(sunFor(GOIANIA), { sunrise: "5:39 AM", sunset: "6:46 PM", sameDay: true })
})

test("Tokyo's sunrise is in Tokyo time", () => {
    assert.deepEqual(sunFor(TOKYO), { sunrise: "6:43 AM", sunset: "4:29 PM", sameDay: true })
})

test("Oakland's times don't change", () => {
    assert.deepEqual(sunFor(OAKLAND), { sunrise: "7:17 AM", sunset: "4:51 PM", sameDay: true })
})
