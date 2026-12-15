// Weather decisions that don't touch the page, so they can be tested on their own.
// weather.js does the fetching and drawing, and asks this file what to show.


// "Rain soon": a heads-up line when rain is likely in the next 12 hours

// The hourly chance of rain that counts as "likely"
export const RAIN_LIKELY_PERCENT = 50

export function getRainSoonText(periods, now, timeZone) {
    // Returns the line to show, or "" when no rain is likely.
    // "now" is passed in (instead of reading the clock here) so a test can say "pretend it's 11 AM".
    // "timeZone" is the place's, like "Asia/Tokyo", so times read as local times there.

    // The next 12 hours, starting with the hour we're in now
    const next12Hours = periods
        .filter(period => new Date(period.endTime) > now)
        .slice(0, 12)

    const isLikely = period => (period.probabilityOfPrecipitation?.value ?? 0) >= RAIN_LIKELY_PERCENT
    const firstWet = next12Hours.findIndex(isLikely)

    // No rain likely: show nothing
    if (firstWet === -1) return ""

    // Snow gets its own word and emoji
    const isSnow = next12Hours[firstWet].shortForecast.includes("Snow")
    const label = isSnow ? "❄️ Snow" : "🌧️ Rain"

    // Rain is coming later: say when it starts
    if (firstWet > 0) return `${label} likely around ${formatHour(next12Hours[firstWet].startTime, timeZone)}`

    // Wet right now: say when it should let up
    const firstDry = next12Hours.findIndex(period => !isLikely(period))
    return firstDry === -1
        ? `${label} likely for the next 12 hours`
        : `${label} likely until ${formatHour(next12Hours[firstDry].startTime, timeZone)}`
}

// Turning times into words, in the place's own time zone.
// "timeZone" is a name like "America/Los_Angeles" or "Asia/Tokyo". Without one,
// JavaScript uses the computer's time zone, which is only right for places in your own.

export function formatHour(time, timeZone) {
    // "2026-12-05T16:00:00-08:00" becomes "4 PM"
    return new Date(time).toLocaleTimeString("en-US", { hour: "numeric", timeZone })
}

export function formatWeekday(time, timeZone) {
    // "2026-12-16T06:00:00-08:00" becomes "Wednesday"
    return new Date(time).toLocaleDateString("en-US", { weekday: "long", timeZone })
}

export function formatAlertEnd(time, now, timeZone) {
    // "6:00 PM" if it ends today, otherwise "Thu 6:00 PM" ("today" meaning today in that place)
    const date = new Date(time)
    const clock = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone })

    const dayOf = moment => moment.toLocaleDateString("en-US", { timeZone })
    if (dayOf(date) === dayOf(now)) return clock

    const weekday = date.toLocaleDateString("en-US", { weekday: "short", timeZone })
    return `${weekday} ${clock}`
}

// Weather alerts: cleaning up what the weather service sends

// From least to most serious, as the weather service names them
const SEVERITY_ORDER = ["Unknown", "Minor", "Moderate", "Severe", "Extreme"]

export function cleanAlerts(features) {
    // Turns the weather service's raw list into the alerts we show:
    // skips test messages and cancellations, keeps only the fields we use,
    // and combines alerts with the same name into one.
    const combined = new Map()

    for (const feature of features) {
        const alert = feature.properties
        if (alert.status !== "Actual" || alert.messageType === "Cancel") continue

        const cleaned = {
            event: alert.event,
            severity: alert.severity,
            ends: alert.ends || alert.expires,
            description: unwrapLines(alert.description)
        }

        // The same alert can come more than once: once per area it covers,
        // or once per night (two Cold Weather Advisories). Show it once.
        const existing = combined.get(cleaned.event)
        combined.set(cleaned.event, existing ? combineAlerts(existing, cleaned) : cleaned)
    }

    return [...combined.values()]
}

function combineAlerts(first, second) {
    // Keep the one that ends later (its text is the most up to date),
    // but never lose the more serious severity
    const later = endTime(second) > endTime(first) ? second : first
    const severity = SEVERITY_ORDER.indexOf(second.severity) > SEVERITY_ORDER.indexOf(first.severity)
        ? second.severity
        : first.severity

    return { ...later, severity }
}

function endTime(alert) {
    // An alert without an end time sorts as the earliest
    return alert.ends ? new Date(alert.ends).getTime() : 0
}

function unwrapLines(text) {
    // Alert text arrives with a line break every ~70 characters, plus blank lines between paragraphs.
    // Keep the paragraphs, but join each one back into a single line so it can wrap naturally.
    return String(text ?? "")
        .split("\n\n")
        .map(paragraph => paragraph.replaceAll("\n", " "))
        .join("\n\n")
}

// Daily rows: pairing each day with its night

export function pairDaysAndNights(periods) {
    // The weather service sends alternating 12-hour periods: Today, Tonight, Wednesday, Wednesday Night...
    // Each row is a day plus the night after it (which has that day's low).
    const [current, ...rest] = periods

    // Today: during the day it's today plus tonight; at night it's just tonight
    const today = current.isDaytime
        ? { day: current, night: rest[0] }
        : { day: current, night: null }

    // The next 6 days: each day paired with the night right after it
    const nextDays = rest
        .map((period, index) => ({ day: period, night: rest[index + 1] }))
        .filter(({ day }) => day.isDaytime)
        .slice(0, 6)

    return [today, ...nextDays]
}


// Hourly stops

const ONE_HOUR_MS = 60 * 60 * 1000

export function getNext12Hours(periods, now) {
    // Saved hours can be up to 30 minutes old, so drop any that are already over
    const upcoming = periods.filter(period => new Date(period.endTime) > now)

    // Now, then 3, 6, 9, and 12 hours from now
    return [0, 3, 6, 9, 12]
        .map(hoursAhead => upcoming[hoursAhead])
        .filter(Boolean)
}

export function getDayHours(periods, dayStart) {
    // A day row starts at 6 AM. Show every 3 hours from then until 3 AM the next morning.
    const start = new Date(dayStart).getTime()

    return [0, 3, 6, 9, 12, 15, 18, 21]
        .map(hoursAfter => start + hoursAfter * ONE_HOUR_MS)
        .map(time => periods.find(period => new Date(period.startTime).getTime() === time))
        .filter(Boolean)
}

export function getHoursBetween(periods, firstStop, lastStop) {
    // Every hour from the first stop to the last, for the temperature curve
    const start = new Date(firstStop.startTime).getTime()
    const end = new Date(lastStop.startTime).getTime()

    return periods.filter(period => {
        const time = new Date(period.startTime).getTime()
        return time >= start && time <= end
    })
}


// Weather emoji (used by both the daily rows and the hourly strip)

export function getWeatherEmoji(period) {
    // "Patchy Fog then Mostly Sunny" becomes ["patchy fog", "mostly sunny"]
    const parts = period.shortForecast.toLowerCase().split(" then ")

    const first = getEmojiForText(parts[0], period.isDaytime)
    if (parts.length === 1) return first

    const second = getEmojiForText(parts[1], period.isDaytime)

    // "Sunny then Mostly Sunny" would give ☀️→☀️, so just show one
    if (first === second) return first

    return `${first}<span class="weather-arrow">→</span>${second}`
}

function getEmojiForText(forecast, isDaytime) {
    // Weather that matters most comes first
    if (forecast.includes("thunder")) return "⛈️"
    if (forecast.includes("snow")) return "❄️"
    if (forecast.includes("rain") || forecast.includes("showers") || forecast.includes("drizzle")) return "🌧️"
    if (forecast.includes("fog")) return "🌁"

    // Night: no sun emoji
    if (!isDaytime) {
        if (forecast.includes("cloudy")) return "☁️"
        return "🌙"
    }

    // Day: from sunny to cloudy
    if (forecast.includes("mostly sunny")) return "🌤️"
    if (forecast.includes("partly")) return "⛅"
    if (forecast.includes("mostly cloudy")) return "🌥️"
    if (forecast.includes("cloudy")) return "☁️"
    return "☀️"
}