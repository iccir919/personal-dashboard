import { saveToCache, loadFromCache } from "./cache.js"
import { cleanAlerts } from "./weather_logic.js"

// Weather alerts: warnings, watches and advisories from the National Weather Service.
// Nothing shows unless there's an active alert for the current location.

// Alerts change faster than forecasts, so check more often
const ALERTS_MAX_AGE_MS = 10 * 60 * 1000 // 10 minutes

// The location we want alerts for right now, so a slow request for
// a location you've already switched away from can't overwrite them
let currentAlertsKey = null

export async function getWeatherAlerts(location) {
    const point = `${location.latitude},${location.longitude}`
    const cacheKey = `alerts-${point}`
    currentAlertsKey = cacheKey

    // An empty list is saved too, so "no alerts" doesn't mean asking again on every new tab
    const savedAlerts = loadFromCache(cacheKey, ALERTS_MAX_AGE_MS)
    if (savedAlerts) {
        renderWeatherAlerts(savedAlerts)
        return
    }

    try {
        const res = await fetch(`https://api.weather.gov/alerts/active?point=${point}`)
        if (!res.ok) throw new Error(`Couldn't load weather alerts (status ${res.status})`)

        const data = await res.json()

        // Switched locations while this was loading? Skip it.
        if (cacheKey !== currentAlertsKey) return

        // Skips test messages, removes repeats, keeps what we show (see weather_logic.js)
        const alerts = cleanAlerts(data.features)

        saveToCache(cacheKey, alerts)
        renderWeatherAlerts(alerts)
    } catch (err) {
        // Alerts are a bonus: if they fail, log it and show nothing instead of an error
        console.error("Error loading weather alerts", err)
        if (cacheKey === currentAlertsKey) renderWeatherAlerts([])
    }
}

function renderWeatherAlerts(alerts) {
    document.getElementById("weather-alerts").innerHTML = alerts.map(renderAlert).join("")
}

function renderAlert(alert) {
    // Warnings for dangerous weather get red; everything else (advisories, watches) gets amber
    const isSerious = alert.severity === "Extreme" || alert.severity === "Severe"
    const until = alert.ends ? ` · until ${formatAlertEnd(new Date(alert.ends))}` : ""

    // A dropdown, like the forecast days: click to read the details
    return `
        <details class="weather-alert ${isSerious ? "is-serious" : ""}">
            <summary>⚠️ <strong>${escapeHtml(alert.event)}</strong>${until}</summary>
            <p class="weather-alert-text">${escapeHtml(alert.description)}</p>
        </details>
    `
}

function formatAlertEnd(date) {
    // "6:00 PM" if it ends today, otherwise "Thu 6:00 PM"
    const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    if (date.toDateString() === new Date().toDateString()) return time

    const weekday = date.toLocaleDateString("en-US", { weekday: "short" })
    return `${weekday} ${time}`
}

function escapeHtml(text) {
    // Alert text comes from outside, so make < > & safe before putting it into the page
    return String(text ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
}