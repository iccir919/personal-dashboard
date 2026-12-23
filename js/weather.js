import { saveToCache, loadFromCache } from "./cache.js"
import { updatePinnedLocation } from "./location.js"
import { getWeatherAlerts } from "./weather_alerts.js"
import { usesOpenMeteo, getOpenMeteoUrl, toDailyPeriods, toHourlyPeriods } from "./open_meteo.js"
import { getDefaultUnit, inUnit } from "./units.js"
import { getTimeZoneNote } from "./time_zone.js"
import {
    getRainSoonText, pairDaysAndNights, getNext12Hours, getDayHours, getHoursBetween, getWeatherEmoji,
    formatHour, formatWeekday
} from "./weather_logic.js"

// Weather section

// Shared weather state
let currentForecastUrl = null
let currentHourlyPeriods = null
// The forecast on screen, kept in its source's units so the °F | °C switch can redraw it
let currentForecast = null
// The place's time zone, like "America/Los_Angeles", so times read as local times there
let currentTimeZone = undefined
const FORECAST_MAX_AGE_MS = 30 * 60 * 1000 // 30 minutes

// °F | °C switch

// "F" (°F and mph) or "C" (°C and km/h): the reader's pick, or a guess from their browser's language
const UNIT_KEY = "temperatureUnit"

function getUnit() {
    return localStorage.getItem(UNIT_KEY) ?? getDefaultUnit(navigator.language)
}

function showUnitSwitch() {
    document.querySelectorAll(".unit-btn").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.unit === getUnit()))
    })
}

document.querySelectorAll(".unit-btn").forEach(button => {
    button.addEventListener("click", () => {
        localStorage.setItem(UNIT_KEY, button.dataset.unit)
        showUnitSwitch()
        // Redraw from the saved forecast; nothing new to download
        if (currentForecast) render7DayWeatherForecast(currentForecast)
    })
})

showUnitSwitch()

function showWeatherError(err) {
    console.error("Error loading weather", err)

    document.getElementById("future-forecast-container").innerHTML =
        "<p>Couldn't load the weather right now. Try a new tab in a few minutes.</p>"

    document.getElementById("weather-last-updated").innerText = ""
}

export async function getCurrentLocationWeatherProperties(location) {
    currentTimeZone = location.timezone
    // "Times in Tokyo time", or nothing when the place shares your time
    document.getElementById("time-zone-note").textContent = getTimeZoneNote(new Date(), location.city, location.timezone)

    // Outside the US: Open-Meteo (which has no alerts, so clear any from the last place)
    if (usesOpenMeteo(location)) {
        document.getElementById("weather-alerts").innerHTML = ""
        getOpenMeteoWeather(location)
        return
    }

    getWeatherAlerts(location)

    // Already know this location's forecast area? Skip the lookup.
    if (location.forecastUrl) {
        currentForecastUrl = location.forecastUrl
        currentHourlyPeriods = null
        get7DayWeatherForecast(currentForecastUrl)
        getHourlyForecast(currentForecastUrl)
        return
    }

    try {
        const res = await fetch(`https://api.weather.gov/points/${location.latitude},${location.longitude}`)
        if (!res.ok) throw new Error(`Couldn't look up the forecast area for this location (status ${res.status})`)

        const data = await res.json()
        currentForecastUrl = data.properties.forecast
        currentHourlyPeriods = null

        // Save it with the location so next time we can skip the lookup
        location.forecastUrl = currentForecastUrl
        saveToCache("location", location)
        updatePinnedLocation(location)

        get7DayWeatherForecast(currentForecastUrl)
        getHourlyForecast(currentForecastUrl)
    } catch (err) {
        showWeatherError(err)
    }
}

async function get7DayWeatherForecast(forecastUrl) {
    // Each place gets its own saved forecast, named after its forecast URL
    const cacheKey = `forecast-${forecastUrl}`

    const savedForecast = loadFromCache(cacheKey, FORECAST_MAX_AGE_MS)
    if (savedForecast) {
        render7DayWeatherForecast(savedForecast.properties)
        return
    }

    try {
        const res = await fetch(forecastUrl)
        if (!res.ok) throw new Error(`Couldn't load the forecast (status ${res.status})`)

        const data = await res.json()

        // If the ZIP changed while this request was in flight, a newer
        // forecast is on its way. Skip this old one so it can't overwrite it.
        if (forecastUrl !== currentForecastUrl) return

        saveToCache(cacheKey, { properties: data.properties })
        render7DayWeatherForecast(data.properties)
    } catch (err) {
        if (forecastUrl === currentForecastUrl) showWeatherError(err)
    }
}

// Weather outside the US, from Open-Meteo

async function getOpenMeteoWeather(location) {
    const url = getOpenMeteoUrl(location)
    // The URL doubles as the "which place is showing" marker, like a forecast URL does
    currentForecastUrl = url
    currentHourlyPeriods = null
    const cacheKey = `open-meteo-${url}`

    // The raw numbers are saved, and turned into periods each time,
    // so "Today" and "Tonight" are always worked out from the current time
    let saved = loadFromCache(cacheKey, FORECAST_MAX_AGE_MS)

    if (!saved) {
        try {
            const res = await fetch(url)
            if (!res.ok) throw new Error(`Couldn't load the forecast (status ${res.status})`)
            const data = await res.json()

            // A newer place was chosen while this was loading, so skip it
            if (url !== currentForecastUrl) return

            saved = { fetchedAt: new Date().toISOString(), data }
            saveToCache(cacheKey, saved)
        } catch (err) {
            if (url === currentForecastUrl) showWeatherError(err)
            return
        }
    }

    // Turn Open-Meteo's numbers into the same periods the weather service sends (see open_meteo.js)
    currentHourlyPeriods = toHourlyPeriods(saved.data)
    render7DayWeatherForecast({
        generatedAt: saved.fetchedAt,
        periods: toDailyPeriods(saved.data, new Date())
    })
}

function render7DayWeatherForecast(forecast) {
    currentForecast = forecast
    const forecastGenerationDatetime = new Date(forecast.generatedAt)

    // In the place's own time, like the rest of the forecast
    const generatedDate = forecastGenerationDatetime.toLocaleDateString("en-US", { timeZone: currentTimeZone })
    const generatedTime = forecastGenerationDatetime.toLocaleTimeString("en-US", { timeZone: currentTimeZone })
    document.getElementById("weather-last-updated").innerText = `Forecast generated: ${generatedDate} at ${generatedTime}`

    // Today and the next 6 days, each a day plus its night (see weather_logic.js)
    const unit = getUnit()
    const rows = pairDaysAndNights(forecast.periods.map(period => inUnit(period, unit)))

    document.getElementById("future-forecast-container").innerHTML =
        rows.map((row, index) => renderDayRow(row, index === 0)).join("")

    // Fill in each day's hours (if the hourly forecast has already loaded)
    renderAllHourlyStrips()

    function renderDayRow({ day, night }, isToday) {
        // Low on the left, high on the right (like Apple Weather)
        const temperatures = night
            ? `<span class="weather-low">${night.temperature}°</span> / ${day.temperature}°`
            : `${day.temperature}°`
        const details = day.detailedForecast

        // Use the weekday, since the weather service sometimes says "Thanksgiving Day" instead of "Thursday"
        const name = isToday ? day.name : formatWeekday(day.startTime, currentTimeZone)
        // <details> opens and closes when its <summary> is clicked.
        // Sharing a name means only one can be open at a time. Today starts open.
        return `
            <details class="day-row" name="forecast-days" ${isToday ? "open" : ""}>
                <summary class="weather-period-container">
                    <h4 class="weather-period-name">${name}</h4>
                    ${renderIcon(day)}
                    <span class="weather-wind">${getWind(day)}</span>
                    <p class="weather-period-temperature-text">${temperatures}</p>
                </summary>
                <div class="hourly-strip" data-today="${isToday}" data-day-start="${day.startTime}"></div>
                <p class="day-summary">${details}</p>
            </details>
        `
    }

    function renderIcon(period) {
        const emoji = getWeatherEmoji(period)
        const isWet = ["🌧️", "⛈️", "❄️"].some(wet => emoji.includes(wet))
        const chance = period.probabilityOfPrecipitation?.value
        const chanceText = isWet && chance ? `<span class="weather-rain-chance">${chance}%</span>` : ""

        return `<span class="weather-period-icon">${emoji}${chanceText}</span>`
    }

    function getWind(period) {
        if (!period.windSpeed) return ""
        const speed = period.windSpeed.replace(" to ", "-")

        // The 16 compass directions, in order, each 22.5° apart (360 / 16)
        const compass = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
                         "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
        const index = compass.indexOf(period.windDirection)

        // Unknown direction? Fall back to the letters
        if (index === -1) return `${period.windDirection} ${speed}`

        // Wind is reported as where it comes FROM, so turn the arrow around (+180°)
        const degrees = index * 22.5 + 180

        return `<span class="wind-arrow" style="transform: rotate(${degrees}deg)">↑</span>${speed}`
    }
}

// Hourly strip (next 12 hours, every 3 hours)

async function getHourlyForecast(forecastUrl) {
    const hourlyUrl = `${forecastUrl}/hourly`
    const cacheKey = `hourly-${hourlyUrl}`

    const saved = loadFromCache(cacheKey, FORECAST_MAX_AGE_MS)
    if (saved) {
        currentHourlyPeriods = saved.periods
        renderAllHourlyStrips()
        return
    }

    try {
        const res = await fetch(hourlyUrl)
        if (!res.ok) throw new Error(`Couldn't load the hourly forecast (status ${res.status})`)

        const data = await res.json()

        // A newer place was chosen while this was loading, so skip it
        if (forecastUrl !== currentForecastUrl) return

        // Keep every hour, but only the fields we use, so the saved data stays small
        const periods = data.properties.periods.map(period => ({
            startTime: period.startTime,
            endTime: period.endTime,
            temperature: period.temperature,
            temperatureUnit: period.temperatureUnit,
            shortForecast: period.shortForecast,
            isDaytime: period.isDaytime,
            probabilityOfPrecipitation: period.probabilityOfPrecipitation
        }))
        saveToCache(cacheKey, { periods })
        currentHourlyPeriods = periods
        renderAllHourlyStrips()
    } catch (err) {
        console.error("Error loading hourly forecast", err)
    }
}

function renderAllHourlyStrips() {
    // The daily rows and the hourly forecast load separately; whichever finishes
    // second fills in the hours. If the hours aren't here yet, there's nothing to do.
    if (!currentHourlyPeriods) return

    renderRainSoon(currentHourlyPeriods)

    // Every hour in the reader's units
    const unit = getUnit()
    const hourly = currentHourlyPeriods.map(period => inUnit(period, unit))

    document.querySelectorAll(".day-row .hourly-strip").forEach(strip => {
        const isToday = strip.dataset.today === "true"
        const stops = isToday
            ? getNext12Hours(hourly, new Date())
            : getDayHours(hourly, strip.dataset.dayStart)

        if (stops.length === 0) return

        // Every hour from the first stop to the last, for the curve
        const hours = getHoursBetween(hourly, stops[0], stops.at(-1))

        // The stops sit in equal columns, so the chart below can line up with them
        strip.innerHTML = `
            <div class="hourly-stops" style="grid-template-columns: repeat(${stops.length}, 1fr)">
                ${stops.map((period, index) => renderHourlyStop(period, isToday && index === 0)).join("")}
            </div>
            ${renderHourChart(stops, hours)}
        `
    })
}

// Temperature curve under the hourly stops

function renderHourChart(stops, hours) {
    const count = stops.length
    const firstMs = new Date(stops[0].startTime).getTime()
    const spanMs = new Date(stops.at(-1).startTime).getTime() - firstMs

    // Left position (as a %) for any hour, so it lines up with the stops above.
    // The stops sit in equal columns: the first is centered half a column from the left,
    // and the last half a column from the right.
    const xFor = period => {
        const progress = spanMs ? (new Date(period.startTime).getTime() - firstMs) / spanMs : 0
        return (0.5 + progress * (count - 1)) / count * 100
    }

    // Warmest hour near the top (24px down), coldest near the bottom (44px down)
    const temperatures = hours.map(period => period.temperature)
    const warmest = Math.max(...temperatures)
    const coldest = Math.min(...temperatures)
    const yFor = temperature => {
        if (warmest === coldest) return 34
        return 44 - (temperature - coldest) / (warmest - coldest) * 20
    }

    // The curve: a line through every hour. The SVG stretches to the chart's width, and
    // non-scaling-stroke keeps the line the same thickness however much it stretches.
    const points = hours.map(period => `${xFor(period)},${yFor(period.temperature)}`).join(" ")
    const curve = `
        <svg class="hour-chart-curve" viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true">
            <polyline points="${points}" vector-effect="non-scaling-stroke" />
        </svg>
    `

    // A dot and a temperature at each stop, as HTML so they don't get stretched
    const labels = stops.map(stop => {
        const x = xFor(stop)
        const y = yFor(stop.temperature)
        return `
            <span class="hour-chart-dot" style="left: ${x}%; top: ${y}px"></span>
            <span class="hour-chart-temp" style="left: ${x}%; top: ${y - 25}px">${stop.temperature}°</span>
        `
    }).join("")

    return `<div class="hour-chart">${curve}${labels}</div>`
}

// "Rain soon": the line itself is worked out in weather_logic.js

function renderRainSoon(periods) {
    document.getElementById("rain-soon").textContent = getRainSoonText(periods, new Date(), currentTimeZone)
}

function renderHourlyStop(period, isNow) {
    const label = isNow
        ? "Now"
        : formatHour(period.startTime, currentTimeZone)

    // The temperature is on the chart below, so a stop is the time, the emoji,
    // and the chance of rain when it's worth mentioning
    const chance = period.probabilityOfPrecipitation?.value ?? 0
    const rainText = chance >= 20 ? `<span class="hourly-rain">💧 ${chance}%</span>` : ""

    return `
        <div class="hourly-stop${isNow ? " is-now" : ""}">
            <span class="hourly-time">${label}</span>
            <span class="hourly-emoji">${getWeatherEmoji(period)}</span>
            ${rainText}
        </div>
    `
}