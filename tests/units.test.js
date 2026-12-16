import { test } from "node:test"
import assert from "node:assert/strict"
import { getDefaultUnit, convertTemperature, convertWindSpeed, inUnit } from "../js/units.js"


// The starting unit

test("browsers set to a US language start on °F", () => {
    assert.equal(getDefaultUnit("en-US"), "F")
    assert.equal(getDefaultUnit("es-US"), "F")
})

test("browsers set to anywhere else start on °C", () => {
    assert.equal(getDefaultUnit("en-GB"), "C")
    assert.equal(getDefaultUnit("pt-BR"), "C")
    assert.equal(getDefaultUnit("ja"), "C")
})

test("a missing language falls back to °C instead of breaking", () => {
    assert.equal(getDefaultUnit(undefined), "C")
})


// Temperatures

test("°C becomes °F", () => {
    // Goiânia's high in your screenshot
    assert.equal(convertTemperature(22, "C", "F"), 72)
    assert.equal(convertTemperature(30, "C", "F"), 86)
    assert.equal(convertTemperature(0, "C", "F"), 32)
})

test("°F becomes °C", () => {
    assert.equal(convertTemperature(72, "F", "C"), 22)
    assert.equal(convertTemperature(32, "F", "C"), 0)
})

test("below freezing works too (-40 is the same in both)", () => {
    assert.equal(convertTemperature(-40, "C", "F"), -40)
    assert.equal(convertTemperature(-2, "C", "F"), 28)
})

test("exact temperatures are rounded only at the end", () => {
    // 21.6°C is 70.9°F, so 71°F. Rounding first would go 21.6 → 22°C → 71.6 → 72°F, a degree off.
    assert.equal(convertTemperature(21.6, "C", "F"), 71)
    // Staying in °C still rounds
    assert.equal(convertTemperature(3.7, "C", "C"), 4)
})


// Wind

test("km/h becomes mph", () => {
    assert.equal(convertWindSpeed("8 km/h", "F"), "5 mph")
})

test("a range in mph becomes a range in km/h", () => {
    assert.equal(convertWindSpeed("5 to 10 mph", "C"), "8 to 16 km/h")
})

test("wind already in the right unit is left alone", () => {
    assert.equal(convertWindSpeed("5 to 10 mph", "F"), "5 to 10 mph")
    assert.equal(convertWindSpeed("8 km/h", "C"), "8 km/h")
})

test("a period without wind stays without wind", () => {
    assert.equal(convertWindSpeed(undefined, "F"), undefined)
})


// Whole periods

test("a weather service period (no unit given, always °F) can be shown in °C", () => {
    const period = { name: "Today", temperature: 58, windSpeed: "5 to 10 mph" }
    assert.deepEqual(inUnit(period, "C"), {
        name: "Today", temperature: 14, temperatureUnit: "C", windSpeed: "8 to 16 km/h"
    })
})

test("an Open-Meteo period can be shown in °F", () => {
    const period = { name: "Today", temperature: 30.2, temperatureUnit: "C", windSpeed: "8 km/h" }
    assert.deepEqual(inUnit(period, "F"), {
        name: "Today", temperature: 86, temperatureUnit: "F", windSpeed: "5 mph"
    })
})

test("converting makes a copy, so the saved forecast keeps its own units", () => {
    const period = { temperature: 30, temperatureUnit: "C", windSpeed: "8 km/h" }
    inUnit(period, "F")
    assert.deepEqual(period, { temperature: 30, temperatureUnit: "C", windSpeed: "8 km/h" })
})
