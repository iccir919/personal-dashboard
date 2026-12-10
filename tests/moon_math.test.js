import { test } from "node:test"
import assert from "node:assert/strict"
import { getPhaseName, findMoonPhases, getMoonPath, getMoonTilt } from "../js/moon_math.js"

// Phase names

test("the four main phases are named at their exact moment", () => {
    assert.equal(getPhaseName(0), "New Moon")
    assert.equal(getPhaseName(0.25), "First Quarter")
    assert.equal(getPhaseName(0.5), "Full Moon")
    assert.equal(getPhaseName(0.75), "Last Quarter")
})

test("the stretches in between get the in-between names", () => {
    assert.equal(getPhaseName(0.1), "Waxing Crescent")
    assert.equal(getPhaseName(0.4), "Waxing Gibbous")
    assert.equal(getPhaseName(0.6), "Waning Gibbous")
    assert.equal(getPhaseName(0.9), "Waning Crescent")
})

test("a day before last quarter is still waning gibbous (the four-day 'Last Quarter' bug)", () => {
    // Nov 29, 2026: 68% lit, phase 0.69. The old code called this "Last Quarter".
    assert.equal(getPhaseName(0.69), "Waning Gibbous")
})

test("just before the cycle restarts counts as new moon", () => {
    // 0.99 rounds to the fifth quarter, which wraps back around to New Moon
    assert.equal(getPhaseName(0.99), "New Moon")
})

// Finding the main phases

const minutesApart = (a, b) => Math.abs(a.getTime() - b.getTime()) / 60000

test("finds the phases of Nov and Dec 2026, in order", () => {
    const phases = findMoonPhases(Date.parse("2026-11-01T00:00:00-08:00"), Date.parse("2027-01-01T00:00:00-08:00"))

    assert.deepEqual(phases.map(phase => phase.name), [
        "Last Quarter", "New Moon", "First Quarter", "Full Moon",
        "Last Quarter", "New Moon", "First Quarter", "Full Moon", "Last Quarter"
    ])
})

test("phase times match timeanddate.com within a few minutes", () => {
    const phases = findMoonPhases(Date.parse("2026-11-20T00:00:00-08:00"), Date.parse("2026-12-02T00:00:00-08:00"))
    const fullMoon = phases.find(phase => phase.name === "Full Moon")
    const lastQuarter = phases.find(phase => phase.name === "Last Quarter")

    // timeanddate.com: Full Moon Nov 24, 2026 at 6:53 AM, Last Quarter Nov 30, 2026 at 10:08 PM (Pacific)
    assert.ok(minutesApart(fullMoon.date, new Date("2026-11-24T06:53:00-08:00")) <= 5)
    assert.ok(minutesApart(lastQuarter.date, new Date("2026-11-30T22:08:00-08:00")) <= 5)
})

test("finds nothing in a window too short to hold a phase", () => {
    // Nov 25 to 27, 2026 sits between the full moon and the last quarter
    const phases = findMoonPhases(Date.parse("2026-11-25T00:00:00-08:00"), Date.parse("2026-11-27T00:00:00-08:00"))
    assert.deepEqual(phases, [])
})

// The drawn moon's shape

test("half lit means a straight line down the middle", () => {
    // The terminator ellipse has zero width
    assert.match(getMoonPath(0.5, true), /A 0 1 /)
})

test("waxing is lit on the right, waning on the left", () => {
    // The outline arc's sweep flag: 1 goes around the right side, 0 around the left
    assert.match(getMoonPath(0.3, true), /^M 0 -1 A 1 1 0 0 1 0 1 /)
    assert.match(getMoonPath(0.3, false), /^M 0 -1 A 1 1 0 0 0 0 1 /)
})

test("a gibbous moon's edge bulges the opposite way to a crescent's (the curve bug)", () => {
    // Same side lit, so only the terminator's sweep flag should differ
    const crescent = getMoonPath(0.25, false)
    const gibbous = getMoonPath(0.75, false)
    assert.ok(crescent.endsWith("A 0.5 1 0 0 1 0 -1"))
    assert.ok(gibbous.endsWith("A 0.5 1 0 0 0 0 -1"))
})

// The drawn moon's tilt

test("no tilt when the lit side already points where the drawing has it", () => {
    // Waxing is drawn lit on the right: -90° counterclockwise from up
    assert.equal(getMoonTilt(true, -90), 0)
    // Waning is drawn lit on the left: +90°
    assert.equal(getMoonTilt(false, 90), 0)
})

test("a waxing moon lit from below gets a quarter turn clockwise", () => {
    // Lit side pointing straight down: 180° counterclockwise from up.
    // The drawing has it pointing right, so it needs a quarter turn clockwise (90°).
    // -270° is the same turn as 90°, so compare after wrapping into 0 to 359.
    const tilt = getMoonTilt(true, 180)
    assert.equal(((tilt % 360) + 360) % 360, 90)
})