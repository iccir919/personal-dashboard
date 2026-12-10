import { getMoonIllumination } from "./suncalc.js"

// Moon calculations that don't touch the page, so they can be tested on their own.
// moon.js uses these and does the drawing.

export const MAIN_PHASES = ["New Moon", "First Quarter", "Full Moon", "Last Quarter"]
const IN_BETWEEN_PHASES = ["Waxing Crescent", "Waxing Gibbous", "Waning Gibbous", "Waning Crescent"]

// Half a day, as a share of the moon's 29.5-day cycle
const HALF_DAY = 0.5 / 29.53

const HOUR_MS = 60 * 60 * 1000
// Main phases are about a week apart, so checking every 6 hours can't skip one
const STEP_MS = 6 * HOUR_MS


// Phase name

export function getPhaseName(phase) {
    // phase goes from 0 to 1: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter.
    // The four main phases are moments, not stretches of days,
    // so only use their names within about half a day of the exact moment.
    const nearest = Math.round(phase * 4)
    if (Math.abs(phase - nearest / 4) < HALF_DAY) return MAIN_PHASES[nearest % 4]

    // Otherwise it's one of the stretches in between
    return IN_BETWEEN_PHASES[Math.floor(phase * 4)]
}


// Finding the main phases (for the timeline)

export function findMoonPhases(startMs, endMs) {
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


// Shape and tilt of the drawn moon

export function getMoonPath(fraction, waxing) {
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

    return [
        "M 0 -1",                                           // start at the top
        `A 1 1 0 0 ${outlineSweep} 0 1`,                    // around the outline to the bottom
        `A ${terminatorWidth} 1 0 0 ${terminatorSweep} 0 -1` // back up along the terminator
    ].join(" ")
}

export function getMoonTilt(waxing, brightLimbAngle) {
    // The path is drawn lit from the right (waxing) or the left (waning).
    // This is how far to rotate it so the lit side points where it really does in the sky.
    // SVG rotates clockwise, while the bright limb angle is counterclockwise, hence the subtraction.
    return (waxing ? -90 : 90) - brightLimbAngle
}