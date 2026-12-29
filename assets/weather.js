(() => {
  const widget = document.getElementById("weather-widget");
  if (!widget) return;

  const icon = widget.querySelector("[data-weather-icon]");
  const temperature = widget.querySelector("[data-weather-temperature]");
  const condition = widget.querySelector("[data-weather-condition]");
  const updated = widget.querySelector("[data-weather-updated]");
  const credit = widget.querySelector("[data-weather-credit]");
  const license = widget.querySelector("[data-weather-license]");
  const disclaimer = widget.querySelector("[data-weather-disclaimer]");
  let loading = false;

  const previewStates = {
    sunny: { kind: "sunny", icon: "☀️", label: "Ясно" },
    cloudy: { kind: "cloudy", icon: "⛅", label: "Облачно" },
    rain: { kind: "rain", icon: "🌧️", label: "Дождь" },
    snow: { kind: "snow", icon: "❄️", label: "Снег" },
    sleet: { kind: "sleet", icon: "🌨️", label: "Мокрый снег" },
    fog: { kind: "fog", icon: "🌫️", label: "Туман" },
    storm: { kind: "storm", icon: "⛈️", label: "Гроза" },
    night: { kind: "night", icon: "🌙", label: "Ясная ночь" }
  };
  const host = window.location.hostname;
  const isPreviewHost = host.endsWith(".loshnica.pages.dev") && host !== "loshnica.pages.dev";
  const requestedPreviewState = isPreviewHost
    ? new URLSearchParams(window.location.search).get("weather-preview")
    : null;
  const previewState = requestedPreviewState ? previewStates[requestedPreviewState] : null;

  function applyPreviewWithoutWeather() {
    if (!previewState) return false;
    document.documentElement.dataset.weather = previewState.kind;
    document.documentElement.dataset.weatherDay = previewState.kind === "night" ? "night" : "day";
    widget.dataset.weather = previewState.kind;
    widget.classList.remove("is-unavailable");
    widget.hidden = false;
    icon.textContent = previewState.icon;
    temperature.textContent = "—";
    condition.textContent = previewState.label;
    updated.textContent = "Демо-сцена · данные временно недоступны";
    widget.setAttribute("aria-label", "Тестовая погодная сцена: " + previewState.label);
    widget.title = "Режим проверки погодного оформления Preview. На Production этот режим отключён.";
    return true;
  }

  function describe(data) {
    const code = Number(data.weather_code);
    const snow = Number(data.snowfall_cm || 0);
    const snowCover = Number(data.snow_depth_cm || 0);
    const rain = Number(data.precipitation_mm || 0);
    const temp = Number(data.temperature_c);
    if ([95, 96, 99].includes(code)) return { kind: "storm", icon: "⛈️", label: "Гроза" };
    if ([56, 57, 66, 67].includes(code) || (snow > 0 && rain > 0) || (snowCover > 0.5 && rain > 0) || (rain > 0 && temp >= -1 && temp <= 1)) {
      return { kind: "sleet", icon: "🌨️", label: "Мокрый снег" };
    }
    if ([71, 73, 75, 77, 85, 86].includes(code) || snow > 0 || snowCover > 0.5) {
      return { kind: "snow", icon: "❄️", label: "Снег" };
    }
    if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code) || rain > 0) {
      return { kind: "rain", icon: "🌧️", label: "Дождь" };
    }
    if ([45, 48].includes(code)) return { kind: "fog", icon: "🌫️", label: "Туман" };
    if (code === 0) return data.is_day === 0
      ? { kind: "night", icon: "🌙", label: "Ясная ночь" }
      : { kind: "sunny", icon: "☀️", label: "Ясно" };
    if ([1, 2, 3].includes(code)) return { kind: "cloudy", icon: data.is_day === 0 ? "☁️" : "⛅", label: "Облачно" };
    return { kind: "cloudy", icon: "☁️", label: "Переменная облачность" };
  }

  function showUnavailable() {
    document.documentElement.dataset.weather = "neutral";
    document.documentElement.dataset.weatherDay = "day";
    widget.hidden = false;
    widget.classList.add("is-unavailable");
    icon.textContent = "🌤️";
    temperature.textContent = "—";
    condition.textContent = "Погода недоступна";
    updated.textContent = "Попробуем обновить позже";
    widget.setAttribute("aria-label", "Погода в Лошнице временно недоступна");
  }

  async function refresh() {
    if (loading || document.visibilityState === "hidden") return;
    loading = true;
    try {
      const response = await fetch("/api/weather", {
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (!response.ok) throw new Error("Weather request failed");
      const data = await response.json();
      if (!Number.isFinite(Number(data.temperature_c)) || !Number.isFinite(Number(data.weather_code))) {
        throw new Error("Weather data is incomplete");
      }

      const state = previewState || describe(data);
      document.documentElement.dataset.weather = state.kind;
      document.documentElement.dataset.weatherDay = state.kind === "night" ? "night" : (data.is_day === 0 && !previewState ? "night" : "day");
      widget.dataset.weather = state.kind;
      widget.classList.toggle("is-stale", Boolean(data.is_stale));
      widget.classList.remove("is-unavailable");
      widget.hidden = false;

      icon.textContent = state.icon;
      temperature.textContent = Math.round(Number(data.temperature_c)) + "°";
      condition.textContent = state.label;
      const timestamp = data.updated_at ? new Date(data.updated_at) : new Date(data.fetched_at);
      const timeText = Number.isNaN(timestamp.getTime())
        ? ""
        : new Intl.DateTimeFormat("ru-BY", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Minsk" }).format(timestamp);
      updated.textContent = previewState
        ? "Демо-сцена" + (timeText ? " · " + timeText : "")
        : (data.is_stale ? "Данные с задержкой" : "Обновлено") + (timeText ? " · " + timeText : "");
      widget.setAttribute("aria-label", (previewState ? "Тестовая погодная сцена: " : "Погода в Лошнице: ") + state.label + ", " + temperature.textContent);
      const provider = data.provider || "open-meteo";
      if (provider === "weatherapi") {
        if (credit) { credit.href = "https://www.weatherapi.com/"; credit.textContent = "WeatherAPI.com"; }
        if (license) license.hidden = true;
        if (disclaimer) disclaimer.hidden = false;
        widget.title = "Текущие погодные условия WeatherAPI.com. " + updated.textContent;
      } else {
        if (credit) { credit.href = "https://open-meteo.com/"; credit.textContent = "Open-Meteo"; }
        if (license) license.hidden = false;
        if (disclaimer) disclaimer.hidden = true;
        widget.title = "Текущая оценка по погодной модели Open-Meteo. " + updated.textContent;
      }
    } catch {
      if (!applyPreviewWithoutWeather() && !widget.dataset.weather) showUnavailable();
      else if (!previewState) updated.textContent = "Нет связи · показаны последние данные";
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
