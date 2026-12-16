// Temperature and wind units: °F with mph, or °C with km/h.
// Forecasts arrive in their source's units (the weather service sends °F and mph,
// Open-Meteo sends °C and km/h) and are turned into the reader's units when drawn.

const KM_PER_MILE = 1.609344

// The starting unit, before the reader has picked one: °F if their browser is set to
// a US language like "en-US" or "es-US", °C everywhere else
export function getDefaultUnit(language) {
    const region = (language ?? "").split("-")[1]
    return region?.toUpperCase() === "US" ? "F" : "C"
}

export function convertTemperature(value, fromUnit, toUnit) {
    if (fromUnit === toUnit) return Math.round(value)
    const converted = toUnit === "F" ? value * 9 / 5 + 32 : (value - 32) * 5 / 9
    return Math.round(converted)
}

// Wind arrives as text: "8 km/h", "5 mph", or a range like "5 to 10 mph"
export function convertWindSpeed(text, toUnit) {
    if (!text) return text
    const wantMph = toUnit === "F"
    const isMph = text.includes("mph")
    if (wantMph === isMph) return text

    // Convert each number, keep the words between them ("to")
    const numbers = text.replace(/\d+(\.\d+)?/g, number => {
        const speed = Number(number)
        return String(Math.round(wantMph ? speed / KM_PER_MILE : speed * KM_PER_MILE))
    })
    return numbers.replace(wantMph ? "km/h" : "mph", wantMph ? "mph" : "km/h")
}

// A copy of a forecast period with its temperature and wind in the reader's units.
// Periods without a unit are from the weather service, which always sends °F.
export function inUnit(period, unit) {
    return {
        ...period,
        temperature: convertTemperature(period.temperature, period.temperatureUnit ?? "F", unit),
        temperatureUnit: unit,
        windSpeed: convertWindSpeed(period.windSpeed, unit)
    }
}
