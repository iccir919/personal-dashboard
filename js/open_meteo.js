// Weather for places outside the US, from Open-Meteo.
// Open-Meteo sends plain lists of numbers. This file turns them into the same "periods"
// the National Weather Service sends (Today, Tonight, Wednesday...), so the rest of the
// dashboard can draw them without knowing where they came from.
// Nothing here touches the page, so it can all be tested.

const HOUR_MS = 60 * 60 * 1000

export function usesOpenMeteo(location) {
    // US places keep the National Weather Service; everywhere else uses Open-Meteo
    return Boolean(location.countryCode) && location.countryCode !== "US"
}

export function getOpenMeteoUrl(location) {
    const params = new URLSearchParams({
        latitude: location.latitude,
        longitude: location.longitude,
        hourly: "temperature_2m,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,is_day",
        daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_direction_10m_dominant",
        // Days start and end at the place's own midnight
        timezone: "auto",
        // Times as exact moments (seconds since 1970), so there's no time zone guessing
        timeformat: "unixtime",
        // Today plus 7 more days: enough for 7 rows, each with the night after it
        forecast_days: "8"
    })
    return `https://api.open-meteo.com/v1/forecast?${params}`
}


// Weather codes into words

// Open-Meteo uses the World Meteorological Organization's weather codes.
// These are the words the weather service would use, so the existing emoji rules work.
const WEATHER_WORDS = {
    0: ["Sunny", "Clear"],              // [day, night]
    1: ["Mostly Sunny", "Mostly Clear"],
    2: "Partly Cloudy",
    3: "Cloudy",
    45: "Fog", 48: "Fog",
    51: "Light Drizzle", 53: "Drizzle", 55: "Heavy Drizzle",
    56: "Freezing Drizzle", 57: "Freezing Drizzle",
    61: "Light Rain", 63: "Rain", 65: "Heavy Rain",
    66: "Freezing Rain", 67: "Freezing Rain",
    71: "Light Snow", 73: "Snow", 75: "Heavy Snow", 77: "Snow",
    80: "Light Rain Showers", 81: "Rain Showers", 82: "Heavy Rain Showers",
    85: "Snow Showers", 86: "Heavy Snow Showers",
    95: "Thunderstorms", 96: "Thunderstorms With Hail", 99: "Thunderstorms With Hail"
}

export function describeWeatherCode(code, isDaytime) {
    const words = WEATHER_WORDS[code]
    if (Array.isArray(words)) return isDaytime ? words[0] : words[1]
    return words ?? "Cloudy"
}


// Wind

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
                 "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]

function toCompass(degrees) {
    // 0° is north, and each of the 16 directions covers 22.5°
    return COMPASS[Math.round(degrees / 22.5) % 16]
}

function describeWind(speed, degrees) {
    return { windSpeed: `${Math.round(speed)} km/h`, windDirection: toCompass(degrees) }
}


// Hourly periods

export function toHourlyPeriods(data) {
    const hourly = data.hourly

    return hourly.time.map((seconds, i) => {
        const start = seconds * 1000
        const isDaytime = hourly.is_day[i] === 1
        return {
            startTime: new Date(start).toISOString(),
            endTime: new Date(start + HOUR_MS).toISOString(),
            // Kept exact; it's rounded when drawn, after any change to °F
            temperature: hourly.temperature_2m[i],
            temperatureUnit: "C",
            shortForecast: describeWeatherCode(hourly.weather_code[i], isDaytime),
            isDaytime,
            probabilityOfPrecipitation: { value: hourly.precipitation_probability[i] },
            ...describeWind(hourly.wind_speed_10m[i], hourly.wind_direction_10m[i])
        }
    })
}


// Day and night periods

export function toDailyPeriods(data, now) {
    // Like the weather service: a day runs 6 AM to 6 PM, and its night 6 PM to 6 AM.
    // The list starts with whatever is happening now: Today, or Tonight.
    const daily = data.daily
    const hours = toHourlyPeriods(data)
    const midnights = daily.time.map(seconds => seconds * 1000)
    const weekday = ms => new Date(ms).toLocaleDateString("en-US", { weekday: "long", timeZone: data.timezone })

    // Which of the days is today (in the place's own time)
    const nowMs = now.getTime()
    let today = midnights.findLastIndex(midnight => midnight <= nowMs)
    if (today === -1) today = 0

    const periods = []

    for (let d = today; d < midnights.length - 1; d++) {
        const dayStart = midnights[d] + 6 * HOUR_MS
        const nightStart = midnights[d] + 18 * HOUR_MS
        const nightEnd = midnights[d + 1] + 6 * HOUR_MS
        const isToday = d === today

        // Before 6 AM today: the rest of last night comes first
        // ("Overnight", the weather service's word for it)
        if (isToday && nowMs < dayStart) {
            periods.push(makeNight(hours, midnights[d], dayStart, "Overnight"))
        }

        // The day, unless it's already over
        if (!isToday || nowMs < nightStart) {
            periods.push({
                name: isToday ? "Today" : weekday(midnights[d]),
                startTime: new Date(dayStart).toISOString(),
                endTime: new Date(nightStart).toISOString(),
                isDaytime: true,
                temperature: daily.temperature_2m_max[d],
                temperatureUnit: "C",
                shortForecast: describeWeatherCode(daily.weather_code[d], true),
                probabilityOfPrecipitation: { value: daily.precipitation_probability_max[d] },
                ...describeWind(daily.wind_speed_10m_max[d], daily.wind_direction_10m_dominant[d]),
                // Open-Meteo has no written forecasts
                detailedForecast: ""
            })
        }

        const nightName = isToday ? "Tonight" : `${weekday(midnights[d])} Night`
        periods.push(makeNight(hours, nightStart, nightEnd, nightName))
    }

    return periods
}

function makeNight(hours, startMs, endMs, name) {
    // A night's numbers come from its hours: the coldest temperature is the low,
    // the highest chance of rain and the most serious weather stand for the whole night
    const nightHours = hours.filter(hour => {
        const time = new Date(hour.startTime).getTime()
        return time >= startMs && time < endMs
    })

    const coldest = Math.min(...nightHours.map(hour => hour.temperature))
    const wettest = Math.max(...nightHours.map(hour => hour.probabilityOfPrecipitation.value ?? 0))
    const worst = mostSeriousHour(nightHours)

    return {
        name,
        startTime: new Date(startMs).toISOString(),
        endTime: new Date(endMs).toISOString(),
        isDaytime: false,
        temperature: coldest,
        temperatureUnit: "C",
        shortForecast: worst.shortForecast,
        probabilityOfPrecipitation: { value: wettest },
        windSpeed: worst.windSpeed,
        windDirection: worst.windDirection,
        detailedForecast: ""
    }
}

// How much a forecast matters, so a night with an hour of snow shows snow, not "Clear"
const SERIOUSNESS = ["Thunder", "Snow", "Rain", "Drizzle", "Fog", "Cloudy"]

function mostSeriousHour(hours) {
    const rank = hour => {
        const index = SERIOUSNESS.findIndex(word => hour.shortForecast.includes(word))
        return index === -1 ? SERIOUSNESS.length : index
    }
    return hours.reduce((worst, hour) => rank(hour) < rank(worst) ? hour : worst)
}
