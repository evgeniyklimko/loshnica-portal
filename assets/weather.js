(() => {
  const widget = document.getElementById("weather-widget");
  if (!widget) return;
  const temperature = widget.querySelector("[data-weather-temperature]");
  const conditionIcon = widget.querySelector("[data-weather-icon]");
  const weatherIcons = { sunny:"☀", cloudy:"☁", rain:"☂", snow:"❄", sleet:"❄", fog:"≋", storm:"ϟ", night:"☾" };
  const weatherNames = { sunny:"Ясно", cloudy:"Облачно", rain:"Дождь", snow:"Снег", sleet:"Мокрый снег", fog:"Туман", storm:"Гроза", night:"Ясная ночь" };
  let loading = false;

  const previewStates = {
    sunny: "sunny", cloudy: "cloudy", rain: "rain", snow: "snow",
    sleet: "sleet", fog: "fog", storm: "storm", night: "night"
  };
  const host = window.location.hostname;
  const isPreviewHost = host.endsWith(".loshnica.pages.dev") && host !== "loshnica.pages.dev";
  const requestedPreviewState = isPreviewHost
    ? new URLSearchParams(window.location.search).get("weather-preview")
    : null;
  const previewState = previewStates[requestedPreviewState] || null;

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
    document.documentElement.dataset.weather = kind;
    document.documentElement.dataset.weatherDay = kind === "night" ? "night" : "day";
    widget.dataset.weather = kind;
    widget.hidden = false;
    temperature.textContent = formatTemperature(value);
    conditionIcon.textContent = weatherIcons[kind] || weatherIcons.cloudy;
    conditionIcon.setAttribute("title", weatherNames[kind] || "Погода");
    widget.setAttribute("aria-label", "Погода в Лошнице: " + (weatherNames[kind] || "Облачно") + ", " + temperature.textContent);
  }

  async function refresh() {
    if (loading || document.visibilityState === "hidden") return;
    loading = true;
    try {
      const response = await fetch("/api/weather", { cache: "no-store", headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Weather request failed");
      const data = await response.json();
      if (!Number.isFinite(Number(data.temperature_c)) || !Number.isFinite(Number(data.weather_code))) throw new Error("Weather data is incomplete");
      applyWeather(previewState || describe(data), data.temperature_c);
    } catch {
      if (previewState) {
        document.documentElement.dataset.weather = previewState;
        document.documentElement.dataset.weatherDay = previewState === "night" ? "night" : "day";
        widget.dataset.weather = previewState;
        widget.hidden = true;
      } else if (!widget.dataset.weather) {
        widget.hidden = true;
      }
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
