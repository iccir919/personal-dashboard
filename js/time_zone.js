// Time zone helpers, so a place's times read in that place's own time:
// Tokyo's sunrise as "6:46 AM", not as whatever time that is in Oakland.

// Minutes ahead of UTC in a time zone at a given moment: 540 for Tokyo, -480 for
// Oakland in winter (-420 in summer). With no time zone, the computer's own.
export function getUtcOffset(date, timeZone) {
    if (!timeZone) return -date.getTimezoneOffset()

    // The browser can name the offset: "GMT+09:00", "GMT-03:00", "GMT+05:30", or "GMT" for UTC itself
    const offsetName = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
        .formatToParts(date)
        .find(part => part.type === "timeZoneName").value

    const match = offsetName.match(/([+-])(\d{2}):(\d{2})/)
    if (!match) return 0

    const [, sign, hours, minutes] = match
    return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes))
}

// A Date as "5:06 PM" in the time zone. Near the poles the sun can skip rising or setting,
// so the Date may be missing.
export function formatTime(date, timeZone) {
    if (!date) return "N/A"
    return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone })
}

// Whether two moments fall on the same calendar day in the time zone
export function isSameDay(first, second, timeZone) {
    const day = date => date.toLocaleDateString("en-US", { timeZone })
    return day(first) === day(second)
}

// Is the place in a different time zone from this computer right now?
// Compared by offset, so San Francisco (also Pacific) counts as the same as Oakland.
export function isOtherTimeZone(date, timeZone) {
    if (!timeZone) return false
    return getUtcOffset(date, timeZone) !== getUtcOffset(date, undefined)
}

// The line under the clock: "Tokyo · 1:35 PM", plus the weekday when it's a
// different day there ("Tokyo · 1:35 PM Wednesday"). Empty when the place shares your time.
export function getPlaceClockText(date, city, timeZone) {
    if (!isOtherTimeZone(date, timeZone)) return ""

    const time = formatTime(date, timeZone)
    const weekdayThere = date.toLocaleDateString("en-US", { weekday: "long", timeZone })
    const weekdayHere = date.toLocaleDateString("en-US", { weekday: "long" })

    return weekdayThere === weekdayHere
        ? `${city} · ${time}`
        : `${city} · ${time} ${weekdayThere}`
}

// The note in the weather section: "Times in Tokyo time". Empty when the place shares your time.
export function getTimeZoneNote(date, city, timeZone) {
    return isOtherTimeZone(date, timeZone) ? `Times in ${city} time` : ""
}
