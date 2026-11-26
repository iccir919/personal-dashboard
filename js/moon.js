import { getTimes, getMoonIllumination, getMoonTimes } from "./suncalc.js"

// Moon, sunrise and sunset, all calculated right here in the browser with SunCalc.
// No API means nothing to wait for and nothing that can go down.

const PHASE_NAMES = [
    "New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous",
    "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"
]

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

    // phase goes from 0 to 1: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter.
    // Multiplying by 8 and rounding snaps it to the nearest of the 8 names.
    const { fraction, phase } = getMoonIllumination(now)
    const phaseName = PHASE_NAMES[Math.round(phase * 8) % 8]

    document.getElementById("current-phase").textContent = phaseName
    document.getElementById("illumination").textContent = `${Math.round(fraction * 100)}%`
    updateMoonPhase(fraction, phaseName)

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
                name: ["New Moon", "First Quarter", "Full Moon", "Last Quarter"][quarter],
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

    return `
        <div class="${classes.join(" ")}" title="${phase.name}">
            <span class="moon-timeline-date">${label}</span>
            <span class="moon-timeline-emoji">${PHASE_EMOJI[phase.name]}</span>
        </div>
    `
}


// Drawing the moon

function updateMoonPhase(illumination, curPhase) {
    const moonShadow = document.getElementById("moon-shadow")
    // Reset properties to ensure proper rendering for each phase
    moonShadow.style.transform = ''
    moonShadow.style.borderRadius = "50%"
    moonShadow.style.left = "0"
    moonShadow.style.width = "100%"
    moonShadow.style.display = "block"

    switch(curPhase) {
        case "New Moon":
            // Shadow completely covers the moon
            moonShadow.style.transform = "translateX(0)"
            break
        case "Full Moon":
            // Shadow is completely off-screen (moon is fully lit)
            moonShadow.style.transform = "translateX(100%)"
            break
        case "First Quarter":
            // Right half is lit, left half is shadowed
            // The shadow covers the left half of the moon
            moonShadow.style.width = "50%"
            moonShadow.style.left = "0"
            moonShadow.style.borderRadius = "0" // Creates a semi-circle on the right edge
            moonShadow.style.transform = "translateX(0)"
            break
        case "Last Quarter":
            moonShadow.style.width = "50%"
            moonShadow.style.left = "50%"
            moonShadow.style.borderRadius = "0"
            moonShadow.style.transform = "translateX(0)"
            break
            case "Waxing Crescent":
            case "Waxing Gibbous":
                // Waxing: Shadow moves from right to left, uncovering light from the right.
                // As illumination increases (0 to 1), -((1-illumination)*100) goes from -100% to 0%.
                // Shadow starts fully off-left and moves right to reveal light.
                moonShadow.style.transform = `translateX(${-illumination * 100}%)`
                break;
            case "Waning Gibbous":
            case "Waning Crescent":
                // Waning: Shadow moves from left to right, covering light from the left.
                // As illumination decreases (1 to 0), (1-illumination)*100 goes from 0% to 100%.
                // Shadow starts fully off-right (or centered for full moon) and moves right to cover more.
                moonShadow.style.transform = `translateX(${illumination * 100}%)`
                break
        default:
            moonShadow.style.transform = `translateX(${illumination * 100}%)`
            break

    }

}