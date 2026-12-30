(() => {
  const widget = document.getElementById("weather-widget");
  if (!widget) return;
  const temperature = widget.querySelector("[data-weather-temperature]");
  const icon = widget.querySelector("[data-weather-icon]");
  let loading = false;
  const CACHE_KEY = "loshnica.header-weather.v1";

  function formatTemperature(value) {
    const rounded = Math.round(Number(value));
    return (rounded > 0 ? "+" : rounded < 0 ? "−" : "") + rounded + "°";
  }

  function describe(data) {
    const code = Number(data.weather_code);
    const snow = Number(data.snowfall_cm || 0);
    const snowCover = Number(data.snow_depth_cm || 0);
    const rain = Number(data.precipitation_mm || 0);
    const temp = Number(data.temperature_c);
    if ([95, 96, 99].includes(code)) return "storm";
    if ([56, 57, 66, 67].includes(code) || (snow > 0 && rain > 0) || (snowCover > 0.5 && rain > 0) || (rain > 0 && temp >= -1 && temp <= 1)) return "sleet";
    if ([71, 73, 75, 77, 85, 86].includes(code) || snow > 0 || snowCover > 0.5) return "snow";
    if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code) || rain > 0) return "rain";
    if ([45, 48].includes(code)) return "fog";
    if (code === 0) return data.is_day === 0 ? "night" : "sunny";
    return "cloudy";
  }

  function applyWeather(kind, value) {
    widget.hidden = false;
    temperature.textContent = formatTemperature(value);
    const safeKind = ["sunny", "cloudy", "rain", "storm", "snow", "sleet", "fog", "night"].includes(kind) ? kind : "cloudy";
    const imagePath = "/assets/weather/" + safeKind + ".svg";

    if (icon) {
      let image = icon.querySelector("img");
      // Keep the existing image node when the weather symbol has not changed.
      // This avoids a visible icon flash when fresh data arrives after navigation.
      if (!image || image.getAttribute("src") !== imagePath) {
        image = document.createElement("img");
        image.src = imagePath;
        image.alt = "";
        image.width = 28;
        image.height = 28;
        image.decoding = "async";
        icon.replaceChildren(image);
      }
    }
    widget.setAttribute("aria-label", "Погода в Лошнице: " + temperature.textContent);
  }

  function readCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (!cached || !Number.isFinite(Number(cached.temperature_c)) || !Number.isFinite(Number(cached.weather_code))) return null;
      return cached;
    } catch {
      return null;
    }
  }

  function saveCache(data) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        temperature_c: Number(data.temperature_c),
        weather_code: Number(data.weather_code),
        snowfall_cm: Number(data.snowfall_cm || 0),
        snow_depth_cm: Number(data.snow_depth_cm || 0),
        precipitation_mm: Number(data.precipitation_mm || 0),
        is_day: Number(data.is_day),
        saved_at: Date.now()
      }));
    } catch {
      // Storage may be unavailable; live weather still works normally.
    }
  }

  // Restore the last known reading synchronously before requesting fresh data.
  // This keeps the header weather visible while the user moves between pages.
  const cached = readCache();
  if (cached) applyWeather(describe(cached), cached.temperature_c);

  async function refresh() {
    if (loading || document.visibilityState === "hidden") return;
    loading = true;
    try {
      const response = await fetch("/api/weather", { cache: "no-store", headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Weather request failed");
      const data = await response.json();
      if (!Number.isFinite(Number(data.temperature_c)) || !Number.isFinite(Number(data.weather_code))) throw new Error("Weather data is incomplete");
      saveCache(data);
      applyWeather(describe(data), data.temperature_c);
    } catch {
      // Keep the last successful header reading; page backgrounds are weather-independent.
    } finally {
      loading = false;
    }
  }

  refresh();
  window.setInterval(refresh, 30 * 60 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh();
  });
})();
