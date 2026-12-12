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