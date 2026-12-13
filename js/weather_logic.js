// Weather decisions that don't touch the page, so they can be tested on their own.
// weather.js does the fetching and drawing, and asks this file what to show.


// "Rain soon": a heads-up line when rain is likely in the next 12 hours

// The hourly chance of rain that counts as "likely"
export const RAIN_LIKELY_PERCENT = 50

export function getRainSoonText(periods, now) {
    // Returns the line to show, or "" when no rain is likely.
    // "now" is passed in (instead of reading the clock here) so a test can say "pretend it's 11 AM".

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
    if (firstWet > 0) return `${label} likely around ${formatHour(next12Hours[firstWet].startTime)}`

    // Wet right now: say when it should let up
    const firstDry = next12Hours.findIndex(period => !isLikely(period))
    return firstDry === -1
        ? `${label} likely for the next 12 hours`
        : `${label} likely until ${formatHour(next12Hours[firstDry].startTime)}`
}

function formatHour(time) {
    // "2026-12-05T16:00:00-08:00" becomes "4 PM"
    return new Date(time).toLocaleTimeString("en-US", { hour: "numeric" })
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