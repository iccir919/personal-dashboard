// Location decisions that don't touch the page, so they can be tested on their own.
// location.js does the searching, saving and drawing.

// Search stays inside the US until the dashboard can get weather for other countries
const SEARCH_COUNTRY = "US"

export function getSearchUrl(query) {
    // Open-Meteo's place search: takes a city ("Portland"), a city and state ("Danville, CA") or a ZIP code
    const params = new URLSearchParams({
        name: query.trim(),
        count: "5",
        language: "en",
        format: "json",
        countryCode: SEARCH_COUNTRY
    })
    return `https://geocoding-api.open-meteo.com/v1/search?${params}`
}

export function getSearchResults(data) {
    // When nothing matches, Open-Meteo leaves "results" out entirely instead of sending an empty list
    return data.results ?? []
}

export function describeResult(result) {
    // "Portland · Oregon, United States", so places with the same name can be told apart
    const where = [result.admin1, result.country].filter(Boolean).join(", ")
    return where ? `${result.name} · ${where}` : result.name
}

export function toLocation(result) {
    // Keeps only what the dashboard uses from a search result
    return {
        id: result.id,
        city: result.name,
        region: result.admin1 ?? "",
        country: result.country ?? "",
        countryCode: result.country_code,
        timezone: result.timezone,
        latitude: result.latitude,
        longitude: result.longitude
    }
}

export function isSamePlace(a, b) {
    // Every place found by search has its own id
    return Boolean(a && b) && a.id !== undefined && a.id === b.id
}

export function isOldFormatPlace(place) {
    // Places saved by the old ZIP form, before the search box, have no id
    return Boolean(place) && place.id === undefined
}