import { test } from "node:test"
import assert from "node:assert/strict"
import { pickHomePlace, getTimeOfDay } from "../js/time_of_day.js"

// The computer is on Pacific time (set in package.json), like yours.
// On Tuesday, Dec 22 Oakland's sun rises at 7:21 AM and sets at 4:54 PM.
const OAKLAND = { city: "Oakland", latitude: "37.80437", longitude: "-122.2708", timezone: "America/Los_Angeles" }
const SAN_FRANCISCO = { city: "San Francisco", latitude: "37.77493", longitude: "-122.41942", timezone: "America/Los_Angeles" }
const TOKYO = { city: "Tokyo", latitude: 35.6895, longitude: 139.69171, timezone: "Asia/Tokyo" }

// A time on Dec 22, on your clock
const at = time => new Date(`2026-12-22T${time}:00-08:00`)


// Picking your home place

test("home is the first pinned place on your clock, even if another place comes first", () => {
    assert.equal(pickHomePlace([TOKYO, OAKLAND, SAN_FRANCISCO], at("14:00")), OAKLAND)
})

test("with no pinned place on your clock, there's no home", () => {
    assert.equal(pickHomePlace([TOKYO], at("14:00")), null)
    assert.equal(pickHomePlace([], at("14:00")), null)
})


// Your time of day, from Oakland's sun

test("an hour around sunrise is dawn", () => {
    assert.equal(getTimeOfDay(at("07:00"), OAKLAND), "dawn")
    assert.equal(getTimeOfDay(at("08:15"), OAKLAND), "dawn")
})

test("between dawn and dusk is day", () => {
    assert.equal(getTimeOfDay(at("12:00"), OAKLAND), "day")
})

test("an hour around sunset is dusk", () => {
    assert.equal(getTimeOfDay(at("16:30"), OAKLAND), "dusk")
    assert.equal(getTimeOfDay(at("17:50"), OAKLAND), "dusk")
})

test("after dusk and before dawn is night", () => {
    assert.equal(getTimeOfDay(at("18:30"), OAKLAND), "night")
    assert.equal(getTimeOfDay(at("03:00"), OAKLAND), "night")
})


// The reason for this change

test("viewing Tokyo during your afternoon keeps an afternoon background", () => {
    // Tokyo is the place on screen, but home is still Oakland, so 2 PM is day.
    // (With Tokyo's sun it would be "dawn": Tokyo's sunrise is 1:47 PM on your clock.)
    const home = pickHomePlace([TOKYO, OAKLAND], at("14:00"))
    assert.equal(getTimeOfDay(at("14:00"), home), "day")
})


// Without a home place

test("with no home place, typical times are used (sunrise 6:45 AM, sunset 5 PM)", () => {
    assert.equal(getTimeOfDay(at("06:00"), null), "dawn")
    assert.equal(getTimeOfDay(at("12:00"), null), "day")
    assert.equal(getTimeOfDay(at("22:00"), null), "night")
})
