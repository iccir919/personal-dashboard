import { getTimes, getMoonIllumination, getMoonPosition, getMoonTimes } from "./suncalc.js"

// Moon, sunrise and sunset, all calculated right here in the browser with SunCalc.
// No API means nothing to wait for and nothing that can go down.

const MAIN_PHASES = ["New Moon", "First Quarter", "Full Moon", "Last Quarter"]
const IN_BETWEEN_PHASES = ["Waxing Crescent", "Waxing Gibbous", "Waning Gibbous", "Waning Crescent"]

// Half a day, as a share of the moon's 29.5-day cycle
const HALF_DAY = 0.5 / 29.53

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
// Main phases are about a week apart, so checking every 6 hours can't skip one
const STEP_MS = 6 * HOUR_MS


// Today's moon (and the sun)

export function getMoonInformation(latitude, longitude) {
    const now = new Date()
    // Minutes east of UTC, like -480 for Pacific time, so SunCalc uses today's local calendar day
    const utcOffset = -now.getTimezoneOffset()
    // Saved locations store coordinates as text ("37.8126"), so turn them into numbers
    const lat = Number(latitude)
    const lon = Number(longitude)

    // phase goes from 0 to 1: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter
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
    document.getElementById("sunrise").textContent = formatTime(sun.sunrise)
    document.getElementById("sunset").textContent = formatTime(sun.sunset)

    // Moonrise and moonset go in a hover tooltip on the big moon.
    // Some days the moon only rises or only sets, so either one can be missing.
    const moon = getMoonTimes(now, lat, lon, utcOffset)
    const moonTimes = []
    if (moon.rise) moonTimes.push(`Moonrise ${formatTime(moon.rise)}`)
    if (moon.set) moonTimes.push(`Moonset ${formatTime(moon.set)}`)

    document.querySelector(".moon-container").title = moonTimes.join(" · ")
}

function getPhaseName(phase) {
    // The four main phases are moments, not stretches of days,
    // so only use their names within about half a day of the exact moment
    const nearest = Math.round(phase * 4)
    if (Math.abs(phase - nearest / 4) < HALF_DAY) return MAIN_PHASES[nearest % 4]

    // Otherwise it's one of the stretches in between
    return IN_BETWEEN_PHASES[Math.floor(phase * 4)]
}

function formatTime(date) {
    // A Date becomes "5:06 PM". Near the poles the sun can skip rising or setting, so it may be missing.
    if (!date) return "N/A"
    return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
}


// Timeline of recent and upcoming phases

const PHASE_EMOJI = {
    "New Moon": "🌑",
    "First Quarter": "🌓",
    "Full Moon": "🌕",
    "Last Quarter": "🌗"
}

export function getMoonPhases() {
    // About a month back and a month ahead covers three past phases and three upcoming ones
    const now = Date.now()
    const phases = findMoonPhases(now - 35 * DAY_MS, now + 35 * DAY_MS)
    showMoonPhases(phases)
}

function findMoonPhases(startMs, endMs) {
    // Walk forward 6 hours at a time. Each time the moon moves into a new quarter
    // (new → first quarter → full → last quarter), one of the four main phases just happened.
    const phases = []
    let previousQuarter = getQuarter(startMs)

    for (let time = startMs + STEP_MS; time <= endMs; time += STEP_MS) {
        const quarter = getQuarter(time)
        if (quarter !== previousQuarter) {
            phases.push({
                name: MAIN_PHASES[quarter],
                date: findExactTime(time - STEP_MS, time, previousQuarter)
            })
            previousQuarter = quarter
        }
    }

    return phases
}

function getQuarter(timeMs) {
    // 0 = new moon to first quarter, 1 = first quarter to full, 2 = full to last quarter, 3 = last quarter to new
    return Math.floor(getMoonIllumination(new Date(timeMs)).phase * 4)
}

function findExactTime(beforeMs, afterMs, quarterBefore) {
    // The phase happened somewhere in this 6-hour window. Cut it in half again and again,
    // keeping the half where the change happens, until it's narrowed down to a minute.
    while (afterMs - beforeMs > 60 * 1000) {
        const middleMs = (beforeMs + afterMs) / 2
        if (getQuarter(middleMs) === quarterBefore) beforeMs = middleMs
        else afterMs = middleMs
    }
    return new Date(afterMs)
}

function showMoonPhases(phases) {
    const now = new Date()

    // Position of the first phase that hasn't happened yet
    const nextIndex = phases.findIndex(phase => phase.date > now)
    if (nextIndex === -1) return

    // Three before it, and it plus two more after
    const shown = phases.slice(Math.max(0, nextIndex - 3), nextIndex + 3)

    document.getElementById("moon-timeline").innerHTML = shown.map(renderTimelinePhase).join("")
}

function renderTimelinePhase(phase) {
    const isToday = phase.date.toDateString() === new Date().toDateString()
    const isPast = phase.date <= new Date()

    // Today's phase shows its time; the rest show their date
    const label = isToday
        ? phase.date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
        : phase.date.toLocaleDateString("en-US", { month: "short", day: "numeric" })

    const classes = ["moon-timeline-phase"]
    if (isPast) classes.push("is-past")
    if (isToday) classes.push("is-today")

    // Hovering shows the exact moment, like "Full Moon · Wed, Dec 23 at 5:28 PM"
    const exactTime = phase.date.toLocaleString("en-US", {
        weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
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
    // The lit part of the moon has two edges:
    //   1. Half of the moon's outline: the right half while waxing, the left half while waning
    //   2. The line between light and dark, which is half of an ellipse.
    //      It's a straight line at 50% lit, and as wide as the moon at 0% and 100%.
    // The SVG works on a moon of radius 1 centered at 0,0, so the top is 0,-1 and the bottom is 0,1.
    const terminatorWidth = Math.abs(1 - 2 * fraction)

    // An SVG arc's "sweep" flag says which way it curves: 1 = clockwise, 0 = counterclockwise
    const outlineSweep = waxing ? 1 : 0
    // A crescent's edge bulges toward the lit side; a gibbous moon's bulges toward the dark side
    const terminatorSweep = (fraction < 0.5) === waxing ? 0 : 1

    const path = [
        "M 0 -1",                                           // start at the top
        `A 1 1 0 0 ${outlineSweep} 0 1`,                    // around the outline to the bottom
        `A ${terminatorWidth} 1 0 0 ${terminatorSweep} 0 -1` // back up along the terminator
    ].join(" ")

    // The path above is drawn lit from the right (waxing) or the left (waning).
    // Rotate it so the lit side points where it really does in the sky right now.
    // SVG rotates clockwise, while the bright limb angle is counterclockwise, hence the subtraction.
    const tilt = (waxing ? -90 : 90) - brightLimbAngle

    const moonLit = document.getElementById("moon-lit")
    moonLit.setAttribute("d", path)
    moonLit.setAttribute("transform", `rotate(${tilt})`)
}