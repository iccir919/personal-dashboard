import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
    getSearchUrl, getSearchResults, describeResult, toLocation,
    isSamePlace, isOldFormatPlace
} from "../js/location_logic.js"

// Real responses from Open-Meteo's place search, saved in tests/fixtures,
// so these tests use exactly what the search sends, without going online.
function loadFixture(name) {
    const path = new URL(`./fixtures/${name}`, import.meta.url)
    return JSON.parse(readFileSync(path, "utf8"))
}

const zipSearch = loadFixture("geocoding_94612.json")
const portlandSearch = loadFixture("geocoding_portland.json")
const noResults = loadFixture("geocoding_no_results.json")
const tokyoSearch = loadFixture("geocoding_tokyo.json")

// Searching

test("the search URL asks for up to 5 places, anywhere in the world", () => {
    const url = new URL(getSearchUrl("Portland"))
    assert.equal(url.searchParams.get("name"), "Portland")
    assert.equal(url.searchParams.get("count"), "5")
    // No country filter: the search used to be limited to the US
    assert.equal(url.searchParams.has("countryCode"), false)
})

test("a search with a comma or spaces is sent safely", () => {
    // "Danville, CA" has a comma and a space, which have to be encoded in a URL
    const url = getSearchUrl("  Danville, CA ")
    assert.ok(url.includes("name=Danville%2C+CA"))
})

test("lists every match, in the order Open-Meteo sends them", () => {
    const results = getSearchResults(portlandSearch)
    assert.deepEqual(results.map(describeResult), [
        "Portland · Oregon, United States",
        "Portland · Maine, United States",
        "Portland · Indiana, United States",
        "Portland · Texas, United States",
        "Portland · Tennessee, United States"
    ])
})

test("a search with no matches gives an empty list, not an error", () => {
    // Open-Meteo leaves "results" out when nothing matches
    assert.deepEqual(getSearchResults(noResults), [])
})

test("a ZIP code finds its city", () => {
    const [oakland] = getSearchResults(zipSearch)
    assert.equal(describeResult(oakland), "Oakland · California, United States")
})

test("a match without a state or country shows just its name", () => {
    assert.equal(describeResult({ name: "Somewhere" }), "Somewhere")
})


// Saving a place

test("a picked place keeps only what the dashboard uses", () => {
    const [oakland] = getSearchResults(zipSearch)
    assert.deepEqual(toLocation(oakland), {
        id: 5378538,
        city: "Oakland",
        region: "California",
        country: "United States",
        countryCode: "US",
        timezone: "America/Los_Angeles",
        latitude: 37.80437,
        longitude: -122.2708
    })
})

test("places with the same name but different ids are different places", () => {
    const [oregon, maine] = getSearchResults(portlandSearch).map(toLocation)
    assert.equal(isSamePlace(oregon, maine), false)
    assert.equal(isSamePlace(oregon, { ...oregon }), true)
})


// Places saved by the old ZIP form

test("places saved by the old ZIP form are recognized", () => {
    const [oakland] = getSearchResults(zipSearch)
    const oldOakland = { zipCode: "94612", city: "Oakland", state: "CA", latitude: "37.8126", longitude: "-122.2443" }

    assert.equal(isOldFormatPlace(oldOakland), true)
    assert.equal(isOldFormatPlace(toLocation(oakland)), false)
    // Nothing saved yet isn't an old place
    assert.equal(isOldFormatPlace(null), false)
})

test("places without ids never match each other", () => {
    // Otherwise every old place would look like the same place
    assert.equal(isSamePlace({ city: "Oakland" }, { city: "Danville" }), false)
})

// Searching worldwide

test("a worldwide search lists places in other countries, with their country", () => {
    const results = getSearchResults(tokyoSearch)
    assert.deepEqual(results.slice(0, 3).map(describeResult), [
        "Tokyo · Tokyo, Japan",
        "Tokyo · Central Province, Papua New Guinea",
        "Tokyo · Karnali Pradesh, Nepal"
    ])
})

test("a place outside the US is saved with its own country and time zone", () => {
    const [tokyo] = getSearchResults(tokyoSearch)
    const location = toLocation(tokyo)
    assert.equal(location.countryCode, "JP")
    assert.equal(location.timezone, "Asia/Tokyo")
})
