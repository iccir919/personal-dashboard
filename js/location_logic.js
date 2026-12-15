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
    // Places found by search have an id. Places saved with the old ZIP form have a ZIP code,
    // and keep it after they're upgraded, so either one can match.
    if (!a || !b) return false
    if (a.id !== undefined && a.id === b.id) return true
    if (a.zipCode !== undefined && a.zipCode === b.zipCode) return true
    return false
}

export function needsUpgrade(place) {
    // Places saved with the old ZIP form don't know their time zone yet
    return Boolean(place) && !place.timezone && Boolean(place.zipCode)
}

export function upgradePlace(oldPlace, result) {
    // Adds the new details to a place saved with the old ZIP form.
    // Its name, coordinates and saved forecast link stay as they were, so its weather doesn't change.
    return {
        ...oldPlace,
        id: result.id,
        region: result.admin1 ?? "",
        country: result.country ?? "",
        countryCode: result.country_code,
        timezone: result.timezone
    }
}

export function upgradePlacesWithZip(places, zipCode, result) {
    // Upgrades every old place saved with this ZIP code, and leaves the rest alone.
    // Matches by ZIP code, the one thing old places are sure to have.
    // (Two ZIPs in the same city get the same id, so the id can't be trusted here.)
    return places.map(place =>
        place?.zipCode === zipCode && needsUpgrade(place) ? upgradePlace(place, result) : place
    )
}