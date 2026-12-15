import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
    getSearchUrl, getSearchResults, describeResult, toLocation,
    isSamePlace, needsUpgrade, upgradePlace, upgradePlacesWithZip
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

// A place saved with the old ZIP form, before the search box existed
const oldOakland = {
    zipCode: "94612",
    city: "Oakland",
    state: "CA",
    latitude: "37.8126",
    longitude: "-122.2443",
    forecastUrl: "https://api.weather.gov/gridpoints/MTR/99,105/forecast"
}


// Searching

test("the search URL asks for up to 5 US places", () => {
    const url = new URL(getSearchUrl("Portland"))
    assert.equal(url.searchParams.get("name"), "Portland")
    assert.equal(url.searchParams.get("count"), "5")
    assert.equal(url.searchParams.get("countryCode"), "US")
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


// Upgrading places saved with the old ZIP form

test("only old ZIP-form places need upgrading", () => {
    const [oakland] = getSearchResults(zipSearch)
    assert.equal(needsUpgrade(oldOakland), true)
    assert.equal(needsUpgrade(toLocation(oakland)), false)
    assert.equal(needsUpgrade(null), false)
})

test("upgrading adds the time zone and country without changing the place's weather", () => {
    const [oakland] = getSearchResults(zipSearch)
    const upgraded = upgradePlace(oldOakland, oakland)

    // New details
    assert.equal(upgraded.timezone, "America/Los_Angeles")
    assert.equal(upgraded.countryCode, "US")
    assert.equal(upgraded.id, 5378538)

    // Unchanged, so the forecast stays exactly the same
    assert.equal(upgraded.latitude, "37.8126")
    assert.equal(upgraded.longitude, "-122.2443")
    assert.equal(upgraded.forecastUrl, oldOakland.forecastUrl)
    assert.equal(upgraded.city, "Oakland")
})

test("an upgraded place still matches its not-yet-upgraded copy", () => {
    // While upgrading, the current place and its pinned copy can briefly differ
    const [oakland] = getSearchResults(zipSearch)
    const upgraded = upgradePlace(oldOakland, oakland)
    assert.equal(isSamePlace(upgraded, oldOakland), true)
    assert.equal(needsUpgrade(upgraded), false)
})

test("upgrading one ZIP leaves the other saved places alone", () => {
    const oldSanFrancisco = { ...oldOakland, zipCode: "94103", city: "San Francisco" }
    const [oakland] = getSearchResults(zipSearch)

    const places = upgradePlacesWithZip([oldOakland, oldSanFrancisco], "94612", oakland)

    assert.equal(places[0].timezone, "America/Los_Angeles")
    assert.equal(places[1].city, "San Francisco")
    assert.equal(places[1].timezone, undefined)
})

test("two ZIPs in the same city stay two separate places (the 'all Danville' bug)", () => {
    // Both ZIPs find the same city, so both upgrades get the same id.
    // Each place must keep its own ZIP and name, and not be merged into the other.
    const oldOakland2 = { ...oldOakland, zipCode: "94610", city: "Oakland Hills" }
    const [oakland] = getSearchResults(zipSearch)

    let places = [oldOakland, oldOakland2]
    places = upgradePlacesWithZip(places, "94612", oakland)
    places = upgradePlacesWithZip(places, "94610", oakland)

    assert.deepEqual(places.map(place => [place.zipCode, place.city]), [["94612", "Oakland"], ["94610", "Oakland Hills"]])
    assert.ok(places.every(place => place.timezone === "America/Los_Angeles"))
})