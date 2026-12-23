import { test } from "node:test"
import assert from "node:assert/strict"
import { isOtherTimeZone, getPlaceClockText, getTimeZoneNote } from "../js/time_zone.js"

// The computer is on Pacific time (set in package.json), like yours.
// 8:35 PM Tuesday in Oakland: already 1:35 PM Wednesday in Tokyo.
const TUESDAY_EVENING = new Date("2026-12-16T04:35:00Z")
// 9:00 AM Tuesday in Oakland: 2:00 PM Tuesday in Goiânia, the same day
const TUESDAY_MORNING = new Date("2026-12-15T17:00:00Z")


// Which places get the extra time

test("a place in another time zone counts as other", () => {
    assert.equal(isOtherTimeZone(TUESDAY_EVENING, "Asia/Tokyo"), true)
    assert.equal(isOtherTimeZone(TUESDAY_EVENING, "America/Sao_Paulo"), true)
})

test("a place on Pacific time doesn't, whatever its zone is called", () => {
    assert.equal(isOtherTimeZone(TUESDAY_EVENING, "America/Los_Angeles"), false)
    // Tijuana has its own zone name but the same clock as Oakland
    assert.equal(isOtherTimeZone(TUESDAY_EVENING, "America/Tijuana"), false)
})

test("a place with no time zone saved doesn't", () => {
    assert.equal(isOtherTimeZone(TUESDAY_EVENING, undefined), false)
})


// The line under the clock

test("on a different day there, the line names the day", () => {
    assert.equal(getPlaceClockText(TUESDAY_EVENING, "Tokyo", "Asia/Tokyo"), "Tokyo · 1:35 PM Wednesday")
})

test("on the same day, the line is just the time", () => {
    assert.equal(getPlaceClockText(TUESDAY_MORNING, "Goiânia", "America/Sao_Paulo"), "Goiânia · 2:00 PM")
})

test("a place that shares your time gets no line", () => {
    assert.equal(getPlaceClockText(TUESDAY_EVENING, "San Francisco", "America/Los_Angeles"), "")
})


// The note in the weather section

test("the weather note names the place", () => {
    assert.equal(getTimeZoneNote(TUESDAY_EVENING, "Tokyo", "Asia/Tokyo"), "Times in Tokyo time")
})

test("a place that shares your time gets no note", () => {
    assert.equal(getTimeZoneNote(TUESDAY_EVENING, "Oakland", "America/Los_Angeles"), "")
})
