import { saveToCache, loadFromCache } from "./cache.js"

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

        const alerts = data.features
            .map(feature => feature.properties)
            // Skip test messages and cancellations
            .filter(alert => alert.status === "Actual" && alert.messageType !== "Cancel")
            // Keep only what we show
            .map(alert => ({
                event: alert.event,
                severity: alert.severity,
                ends: alert.ends || alert.expires,
                description: unwrapLines(alert.description)
            }))
            // The same alert can be listed more than once (once per area it covers)
            .filter((alert, index, all) =>
                all.findIndex(other => other.event === alert.event && other.ends === alert.ends) === index
            )

        saveToCache(cacheKey, alerts)
        renderWeatherAlerts(alerts)
    } catch (err) {
        // Alerts are a bonus: if they fail, log it and show nothing instead of an error
        console.error("Error loading weather alerts", err)
        if (cacheKey === currentAlertsKey) renderWeatherAlerts([])
    }
}

function unwrapLines(text) {
    // Alert text arrives with a line break every ~70 characters, plus blank lines between paragraphs.
    // Keep the paragraphs, but join each one back into a single line so it can wrap naturally.
    return String(text ?? "")
        .split("\n\n")
        .map(paragraph => paragraph.replaceAll("\n", " "))
        .join("\n\n")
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