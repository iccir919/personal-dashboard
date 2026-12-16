import { getTimes, getMoonIllumination, getMoonPosition, getMoonTimes } from "./suncalc.js"
import { getPhaseName, findMoonPhases, getMoonPath, getMoonTilt } from "./moon_math.js"
import { getUtcOffset, formatTime, isSameDay } from "./time_zone.js"

// Moon, sunrise and sunset, all calculated right here in the browser with SunCalc.
// No API means nothing to wait for and nothing that can go down.

const DAY_MS = 24 * 60 * 60 * 1000


// Today's moon (and the sun), for a place and in its own time

export function getMoonInformation(location) {
    const now = new Date()
    // The place's time zone, like "Asia/Tokyo", so its times read as local times there
    const timeZone = location.timezone
    // Minutes ahead of UTC there, like 540 for Tokyo, so SunCalc uses the place's own calendar day.
    // (Oakland's evening is already tomorrow morning in Tokyo, and that's the sunrise to show.)
    const utcOffset = getUtcOffset(now, timeZone)
    // Saved locations store coordinates as text ("37.8126"), so turn them into numbers
    const lat = Number(location.latitude)
    const lon = Number(location.longitude)

    const { fraction, phase, waxing, angle } = getMoonIllumination(now)

    // Which way the lit side points as seen from here, in degrees counterclockwise from straight up.
    // SunCalc's docs: subtract the parallactic angle (how the sky looks rotated from where you stand) from the bright limb's angle.
    const { parallacticAngle } = getMoonPosition(now, lat, lon)
    const brightLimbAngle = angle - parallacticAngle
    const phaseName = getPhaseName(phase)

    document.getElementById("current-phase").textContent = phaseName
    document.getElementById("illumination").textContent = `${Math.round(fraction * 100)}%`
    drawMoon(fraction, waxing, brightLimbAngle)

    const sun = getTimes(now, lat, lon, 0, utcOffset)
    document.getElementById("sunrise").textContent = formatTime(sun.sunrise, timeZone)
    document.getElementById("sunset").textContent = formatTime(sun.sunset, timeZone)

    // Moonrise and moonset go in a hover tooltip on the big moon.
    // Some days the moon only rises or only sets, so either one can be missing.
    const moon = getMoonTimes(now, lat, lon, utcOffset)
    const moonTimes = []
    if (moon.rise) moonTimes.push(`Moonrise ${formatTime(moon.rise, timeZone)}`)
    if (moon.set) moonTimes.push(`Moonset ${formatTime(moon.set, timeZone)}`)

    document.querySelector(".moon-container").title = moonTimes.join(" · ")

    // The timeline's dates follow the place too
    getMoonPhases(timeZone)
}


// Timeline of recent and upcoming phases

const PHASE_EMOJI = {
    "New Moon": "🌑",
    "First Quarter": "🌓",
    "Full Moon": "🌕",
    "Last Quarter": "🌗"
}

function getMoonPhases(timeZone) {
    // About a month back and a month ahead covers three past phases and three upcoming ones
    const now = Date.now()
    const phases = findMoonPhases(now - 35 * DAY_MS, now + 35 * DAY_MS)
    showMoonPhases(phases, timeZone)
}

function showMoonPhases(phases, timeZone) {
    const now = new Date()

    // Position of the first phase that hasn't happened yet
    const nextIndex = phases.findIndex(phase => phase.date > now)
    if (nextIndex === -1) return

    // Three before it, and it plus two more after
    const shown = phases.slice(Math.max(0, nextIndex - 3), nextIndex + 3)

    document.getElementById("moon-timeline").innerHTML = shown.map(phase => renderTimelinePhase(phase, timeZone)).join("")
}

function renderTimelinePhase(phase, timeZone) {
    const isToday = isSameDay(phase.date, new Date(), timeZone)
    const isPast = phase.date <= new Date()

    // Today's phase shows its time; the rest show their date
    const label = isToday
        ? formatTime(phase.date, timeZone)
        : phase.date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone })

    const classes = ["moon-timeline-phase"]
    if (isPast) classes.push("is-past")
    if (isToday) classes.push("is-today")

    // Hovering shows the exact moment, like "Full Moon · Wed, Dec 23 at 5:28 PM"
    const exactTime = phase.date.toLocaleString("en-US", {
        weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone
    }).replace(/, (?=\d+:)/, " at ")

    return `
        <div class="${classes.join(" ")}" title="${phase.name} · ${exactTime}">
            <span class="moon-timeline-date">${label}</span>
            <span class="moon-timeline-emoji">${PHASE_EMOJI[phase.name]}</span>
        </div>
    `
}


// Drawing the moon

function drawMoon(fraction, waxing, brightLimbAngle) {
    // The shape and the tilt are worked out in moon_math.js
    const moonLit = document.getElementById("moon-lit")
    moonLit.setAttribute("d", getMoonPath(fraction, waxing))
    moonLit.setAttribute("transform", `rotate(${getMoonTilt(waxing, brightLimbAngle)})`)
}