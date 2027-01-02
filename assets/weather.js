(() => {
  const widget = document.getElementById("weather-widget");
  if (!widget) return;
  const temperature = widget.querySelector("[data-weather-temperature]");
  const icon = widget.querySelector("[data-weather-icon]");
  let loading = false;
  const dialog = document.getElementById("weather-dialog");
  const hourlyContainer = dialog?.querySelector("[data-weather-hourly]");
  const daysContainer = dialog?.querySelector("[data-weather-days]");
  const updatedLabel = dialog?.querySelector("[data-forecast-updated]");
  let forecastLoading = false;
  let forecastLoadedAt = 0;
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


  function weatherLabel(code) {
    const value = Number(code);
    if (value === 0) return "Ясно";
    if ([1, 2].includes(value)) return "Переменная облачность";
    if (value === 3) return "Пасмурно";
    if ([45, 48].includes(value)) return "Туман";
    if ([51, 53, 55, 56, 57].includes(value)) return "Морось";
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(value)) return "Дождь";
    if ([71, 73, 75, 77, 85, 86].includes(value)) return "Снег";
    if ([95, 96, 99].includes(value)) return "Гроза";
    return "Облачно";
  }

  function weatherSymbol(code, isDay = 1) {
    const value = Number(code);
    if ([95, 96, 99].includes(value)) return "storm";
    if ([56, 57, 66, 67].includes(value)) return "sleet";
    if ([71, 73, 75, 77, 85, 86].includes(value)) return "snow";
    if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(value)) return "rain";
    if ([45, 48].includes(value)) return "fog";
    if (value === 0) return Number(isDay) === 0 ? "night" : "sunny";
    return "cloudy";
  }

  function makeWeatherIcon(code, isDay, size) {
    const image = document.createElement("img");
    image.src = "/assets/weather/" + weatherSymbol(code, isDay) + ".svg";
    image.alt = "";
    image.width = size;
    image.height = size;
    return image;
  }

  function parseForecastTime(value) {
    if (typeof value === "number") return new Date(value * 1000);
    const raw = String(value);
    return new Date(/[zZ]|[+-]\\d{2}:?\\d{2}$/.test(raw) ? raw : raw + "+03:00");
  }

  function localHour(value) {
    return new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Minsk" }).format(parseForecastTime(value));
  }

  function localDay(value) {
    const date = typeof value === "number" ? new Date(value * 1000) : new Date(String(value) + "T12:00:00+03:00");
    return new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Minsk" }).format(date);
  }

  function renderForecast(data) {
    const hourly = data.hourly || {};
    const times = Array.isArray(hourly.time) ? hourly.time : [];
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Minsk", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const rows = times.map((time, index) => ({ time, index })).filter(row => {
      const parsed = parseForecastTime(row.time);
      const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Minsk", year: "numeric", month: "2-digit", day: "2-digit" }).format(parsed);
      return date === today && parsed.getTime() / 1000 >= Date.now() / 1000 - 3600;
    });
    hourlyContainer.replaceChildren();
    rows.forEach(({ time, index }) => {
      const card = document.createElement("article");
      card.className = "weather-hour-card";
      const hour = document.createElement("span");
      hour.className = "weather-hour-time";
      hour.textContent = parseForecastTime(time).getTime() / 1000 < Date.now() / 1000 - 3600 ? "Сейчас" : localHour(time);
      const icon = makeWeatherIcon(hourly.weather_code?.[index], hourly.is_day?.[index], 34);
      const temp = document.createElement("strong");
      temp.className = "weather-hour-temperature";
      temp.textContent = formatTemperature(hourly.temperature_2m?.[index]);
      const rain = document.createElement("span");
      rain.className = "weather-hour-rain";
      const probability = Number(hourly.precipitation_probability?.[index] || 0);
      rain.textContent = probability > 0 ? "💧 " + probability + "%" : " ";
      card.append(hour, icon, temp, rain);
      hourlyContainer.append(card);
    });
    if (!rows.length) hourlyContainer.textContent = "Почасовой прогноз пока недоступен.";

    const daily = data.daily || {};
    const dayTimes = Array.isArray(daily.time) ? daily.time : [];
    daysContainer.replaceChildren();
    dayTimes.slice(1, 4).forEach((date, index) => {
      const item = index + 1;
      const card = document.createElement("article");
      card.className = "weather-day-card";
      const dateLabel = document.createElement("strong");
      dateLabel.className = "weather-day-name";
      dateLabel.textContent = localDay(date);
      const icon = makeWeatherIcon(daily.weather_code?.[item], 1, 42);
      const temperatures = document.createElement("div");
      temperatures.className = "weather-day-temperatures";
      const maximum = document.createElement("strong");
      maximum.textContent = formatTemperature(daily.temperature_2m_max?.[item]);
      const minimum = document.createElement("span");
      minimum.textContent = formatTemperature(daily.temperature_2m_min?.[item]);
      temperatures.append(maximum, minimum);
      const description = document.createElement("span");
      description.className = "weather-day-description";
      description.textContent = weatherLabel(daily.weather_code?.[item]);
      const details = document.createElement("span");
      details.className = "weather-day-details";
      const rainChance = Number(daily.precipitation_probability_max?.[item] || 0);
      const wind = Math.round(Number(daily.wind_speed_10m_max?.[item] || 0));
      details.textContent = "Осадки: " + rainChance + "% · Ветер до " + wind + " км/ч";
      card.append(dateLabel, icon, temperatures, description, details);
      daysContainer.append(card);
    });
    if (!dayTimes.length) daysContainer.textContent = "Прогноз на три дня пока недоступен.";
    if (updatedLabel) updatedLabel.textContent = "Обновлено: " + new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Minsk" }).format(new Date());
  }

  async function loadForecast() {
    if (!dialog || forecastLoading || Date.now() - forecastLoadedAt < 10 * 60 * 1000) return;
    forecastLoading = true;
    hourlyContainer.innerHTML = '<p class="weather-loading">Загружаем почасовой прогноз…</p>';
    daysContainer.innerHTML = '<p class="weather-loading">Загружаем прогноз на три дня…</p>';
    try {
      const response = await fetch("/api/weather?forecast=1", { cache: "no-store", headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Forecast request failed");
      renderForecast(await response.json());
      forecastLoadedAt = Date.now();
    } catch {
      hourlyContainer.textContent = "Не удалось загрузить почасовой прогноз. Попробуйте позже.";
      daysContainer.textContent = "Прогноз временно недоступен.";
      if (updatedLabel) updatedLabel.textContent = "Нет соединения с погодным сервисом";
    } finally {
      forecastLoading = false;
    }
  }

  widget.addEventListener("click", () => {
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    loadForecast();
  });
  dialog?.querySelector("[data-weather-close]")?.addEventListener("click", () => dialog.close());
  dialog?.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });

  refresh();
  window.setInterval(refresh, 30 * 60 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh();
  });
})();
