import { getTimes } from "./suncalc.js"
import { getUtcOffset, isOtherTimeZone } from "./time_zone.js"

// Which part of YOUR day it is (dawn, day, dusk or night), for the background colors.
// It follows your day, not the place you're looking at: with Tokyo selected
// during your afternoon, the background stays an afternoon one.

// Typical sunrise and sunset, for when none of your places is in your time zone
const TYPICAL_SUNRISE_MINUTES = 6 * 60 + 45  // 6:45 AM
const TYPICAL_SUNSET_MINUTES = 17 * 60       // 5:00 PM

// Your "home" for sun times: the first pinned place that shares your clock
// (Oakland for you). Null if every pinned place is somewhere else.
export function pickHomePlace(places, date) {
    return places.find(place => !isOtherTimeZone(date, place.timezone)) ?? null
}

export function getTimeOfDay(date, home) {
    let sunriseMinutes = TYPICAL_SUNRISE_MINUTES
    let sunsetMinutes = TYPICAL_SUNSET_MINUTES

    if (home) {
        const sun = getTimes(date, Number(home.latitude), Number(home.longitude), 0, getUtcOffset(date, undefined))
        // Near the poles the sun can skip rising or setting; keep the typical times then
        if (sun.sunrise && !isNaN(sun.sunrise)) sunriseMinutes = minutesSinceMidnight(sun.sunrise)
        if (sun.sunset && !isNaN(sun.sunset)) sunsetMinutes = minutesSinceMidnight(sun.sunset)
    }

    const nowMinutes = minutesSinceMidnight(date)

    // Within an hour of sunrise or sunset counts as dawn or dusk
    if (Math.abs(nowMinutes - sunriseMinutes) <= 60) return "dawn"
    if (Math.abs(nowMinutes - sunsetMinutes) <= 60) return "dusk"
    if (nowMinutes > sunriseMinutes && nowMinutes < sunsetMinutes) return "day"
    return "night"
}

// 5:06 PM on your clock becomes 1026
function minutesSinceMidnight(date) {
    return date.getHours() * 60 + date.getMinutes()
}
