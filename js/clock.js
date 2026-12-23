import { getPlaceClockText } from "./time_zone.js"

// Time section

// The place being viewed, for the small line under the date when it's in another time zone
let clockPlace = null

export function setClockPlace(location) {
    clockPlace = location
    updateClock()
}

export function getCurrentTime() {
    updateClock()
    setInterval(updateClock, 1000)
}

function updateClock() {
    const now = new Date()
    const time = now.toLocaleTimeString("en-US")
    const date = now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })

    // "Tokyo · 1:35 PM Wednesday", or nothing when the place shares your time
    const placeTime = clockPlace ? getPlaceClockText(now, clockPlace.city, clockPlace.timezone) : ""

    const timeEl = document.getElementById("time-text")
    const dateEl = document.getElementById("date-text")
    const placeTimeEl = document.getElementById("place-time-text")

    // Only touch the page when something actually changed
    if (timeEl.textContent !== time) timeEl.textContent = time
    if (dateEl.textContent !== date) dateEl.textContent = date
    if (placeTimeEl.textContent !== placeTime) placeTimeEl.textContent = placeTime
}
