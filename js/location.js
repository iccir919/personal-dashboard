import { saveToCache, loadFromCache } from "./cache.js"
import { getCurrentLocationWeatherProperties } from "./weather.js"
import { getMoonInformation } from "./moon.js"
import {
    getSearchUrl, getSearchResults, describeResult, toLocation,
    isSamePlace, needsUpgrade, upgradePlacesWithZip
} from "./location_logic.js"

// Current location section

export function getLocationFromLocalStorage() {
    const savedLocation = loadFromCache("location")
    if (savedLocation) {
        showLocation(savedLocation)
        upgradeSavedPlaces()
    }
}


// Place search

const searchForm = document.getElementById("location-search-form")
const searchInput = document.getElementById("location-search-input")
const resultsList = document.getElementById("location-results")
const statusText = document.getElementById("current-location-result")

// Wait until typing pauses before searching, instead of searching on every key
const SEARCH_DELAY_MS = 300
let searchTimer = null

// The latest search, so a slow, older search can't replace newer results
let latestQuery = ""

// What's in the list right now, and which one the arrow keys have highlighted
let currentResults = []
let highlightedIndex = 0

document.getElementById("change-location-btn").addEventListener("click", () => {
    document.getElementById("location-row").hidden = true
    searchForm.hidden = false
    document.getElementById("cancel-search-btn").hidden = false
    searchInput.focus()
})

document.getElementById("cancel-search-btn").addEventListener("click", closeSearch)

searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => searchPlaces(searchInput.value), SEARCH_DELAY_MS)
})

searchInput.addEventListener("keydown", event => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        // Move the highlight, wrapping around at either end
        event.preventDefault()
        if (currentResults.length === 0) return
        const step = event.key === "ArrowDown" ? 1 : -1
        highlightedIndex = (highlightedIndex + step + currentResults.length) % currentResults.length
        renderResults()
    }

    if (event.key === "Escape") closeSearch()
})

searchForm.addEventListener("submit", event => {
    // Enter picks the highlighted match
    event.preventDefault()
    if (currentResults.length > 0) choosePlace(currentResults[highlightedIndex])
})

async function searchPlaces(query) {
    latestQuery = query.trim()

    // One letter matches too much to be useful
    if (latestQuery.length < 2) {
        showResults([])
        statusText.textContent = ""
        return
    }

    try {
        const res = await fetch(getSearchUrl(latestQuery))
        if (!res.ok) throw new Error(`Couldn't search places (status ${res.status})`)
        const data = await res.json()

        // Typed something else while this was loading? Skip it.
        if (query.trim() !== latestQuery) return

        const results = getSearchResults(data)
        showResults(results)
        statusText.textContent = results.length === 0 ? "No places found. Try adding a state, like Danville, CA." : ""
    } catch (err) {
        console.error(err)
        statusText.textContent = "Couldn't search right now. Check your connection and try again."
    }
}

function showResults(results) {
    currentResults = results
    highlightedIndex = 0
    renderResults()
}

function renderResults() {
    resultsList.innerHTML = ""
    resultsList.hidden = currentResults.length === 0

    currentResults.forEach((result, index) => {
        const button = document.createElement("button")
        button.type = "button"
        button.className = "location-result"
        if (index === highlightedIndex) button.classList.add("is-highlighted")
        button.textContent = describeResult(result)
        button.addEventListener("click", () => choosePlace(result))

        const item = document.createElement("li")
        item.appendChild(button)
        resultsList.appendChild(item)
    })
}

function choosePlace(result) {
    const location = toLocation(result)
    saveToCache("location", location)
    pinLocation(location)
    closeSearch()
    showLocation(location)
}

function closeSearch() {
    clearTimeout(searchTimer)
    searchInput.value = ""
    latestQuery = ""
    showResults([])
    statusText.textContent = ""

    // Before any place is saved, the search box is all there is, so it stays open
    if (!loadFromCache("location")) return

    searchForm.hidden = true
    document.getElementById("location-row").hidden = false
}

function showLocation(location) {
    document.body.classList.remove("needs-location")
    searchForm.hidden = true
    document.getElementById("location-row").hidden = false
    document.getElementById("current-location-heading").textContent = "Location"
    statusText.textContent = ""

    renderLocationSwitcher(location)

    getCurrentLocationWeatherProperties(location)
    document.getElementById("weather-section").style.display = "block"
    getMoonInformation(location.latitude, location.longitude)
    document.getElementById("moon-section").style.display = "flex"
}


// Places saved with the old ZIP form

async function upgradeSavedPlaces() {
    // Places saved before the search box don't know their time zone.
    // Look each one up once, by its ZIP code, and save the extra details.
    const zipCodes = new Set(
        [loadFromCache("location"), ...getPinnedLocations()].filter(needsUpgrade).map(place => place.zipCode)
    )

    for (const zipCode of zipCodes) {
        try {
            const res = await fetch(getSearchUrl(zipCode))
            if (!res.ok) continue
            const [result] = getSearchResults(await res.json())
            if (!result) continue

            saveToCache("pinnedLocations", upgradePlacesWithZip(getPinnedLocations(), zipCode, result))
            const [current] = upgradePlacesWithZip([loadFromCache("location")], zipCode, result)
            saveToCache("location", current)
        } catch (err) {
            // Not urgent: it will try again next time
            console.error("Couldn't upgrade saved place", zipCode, err)
        }
    }
}


// Pinned locations

function getPinnedLocations() {
    return loadFromCache("pinnedLocations") || []
}

export function updatePinnedLocation(location) {
    // Replace the pinned copy of this place with the updated one
    const pinned = getPinnedLocations().map(place =>
        isSamePlace(place, location) ? { ...place, ...location } : place
    )
    saveToCache("pinnedLocations", pinned)
}

function renderLocationSwitcher(current) {
    const switcher = document.getElementById("location-switcher")
    switcher.innerHTML = ""

    const pinned = getPinnedLocations()
    const currentIsPinned = pinned.some(place => isSamePlace(place, current))

    // Show every pinned place, plus the current one at the end if it isn't pinned
    const places = currentIsPinned ? pinned : [...pinned, current]

    for (const place of places) {
        const item = document.createElement("span")
        item.className = "pinned-location"

        const switchButton = document.createElement("button")
        switchButton.type = "button"
        switchButton.className = "pinned-location-btn"
        switchButton.textContent = place.city
        // Hovering shows where it is, for places with the same name
        if (place.region) switchButton.title = `${place.city}, ${place.region}`
        if (isSamePlace(place, current)) switchButton.classList.add("is-current")
        switchButton.addEventListener("click", () => switchLocation(place))
        item.appendChild(switchButton)

        // Only pinned places get an unpin ✕
        // Only pinned places get an unpin ✕, and never the last one (there'd be nowhere to switch to)
        if (pinned.length > 1 && pinned.some(p => isSamePlace(p, place))) {
            const unpinButton = document.createElement("button")
            unpinButton.type = "button"
            unpinButton.className = "unpin-btn"
            unpinButton.textContent = "✕"
            unpinButton.title = `Unpin ${place.city}`
            unpinButton.setAttribute("aria-label", `Unpin ${place.city}`)
            unpinButton.addEventListener("click", () => unpinLocation(place))
            item.appendChild(unpinButton)
        }

        switcher.appendChild(item)
    }
}

function pinLocation(location) {
    const pinned = getPinnedLocations()
    // Don't add the same place twice
    if (pinned.some(place => isSamePlace(place, location))) return

    pinned.push(location)
    saveToCache("pinnedLocations", pinned)
}

function unpinLocation(placeToRemove) {
    const pinned = getPinnedLocations().filter(place => !isSamePlace(place, placeToRemove))
    saveToCache("pinnedLocations", pinned)

    // Removing the place you're looking at: switch to the first one that's left
    const current = loadFromCache("location")
    if (isSamePlace(current, placeToRemove) && pinned.length > 0) {
        switchLocation(pinned[0])
        return
    }

    renderLocationSwitcher(current)
}

function switchLocation(place) {
    saveToCache("location", place)
    showLocation(place)
}