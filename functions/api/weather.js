function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=900, stale-while-revalidate=1800",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  });
}

const LOCATION = "54.27611,28.76333";

function weatherApiCodeToWmo(code) {
  const map = {
    1000: 0, 1003: 2, 1006: 3, 1009: 3, 1030: 45, 1063: 61,
    1066: 71, 1069: 68, 1072: 56, 1087: 95, 1114: 75, 1117: 75,
    1135: 45, 1147: 48, 1150: 51, 1153: 51, 1168: 56, 1171: 57,
    1180: 61, 1183: 61, 1186: 63, 1189: 63, 1192: 65, 1195: 65,
    1198: 66, 1201: 67, 1204: 68, 1207: 69, 1210: 71, 1213: 71,
    1216: 73, 1219: 73, 1222: 75, 1225: 75, 1237: 77, 1240: 80,
    1243: 81, 1246: 82, 1249: 85, 1252: 86, 1255: 85, 1258: 86,
    1261: 85, 1264: 86, 1273: 95, 1276: 95, 1279: 96, 1282: 99
  };
  return map[Number(code)] ?? 3;
}


async function fetchOpenMeteoForecast() {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: "54.27611",
    longitude: "28.76333",
    hourly: "temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,is_day,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,sunrise,sunset",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
    precipitation_unit: "mm",
    timezone: "Europe/Minsk",
    forecast_days: "4"
  }).toString();
  const upstream = await fetch(url.toString(), { headers: { Accept: "application/json" } });
  if (!upstream.ok) throw new Error("Open-Meteo forecast returned " + upstream.status);
  const payload = await upstream.json();
  if (!payload.hourly || !payload.daily || !Array.isArray(payload.hourly.time) || !Array.isArray(payload.daily.time)) {
    throw new Error("Open-Meteo forecast is incomplete");
  }
  return {
    location: "Лошница",
    provider: "open-meteo",
    timezone: payload.timezone || "Europe/Minsk",
    hourly: payload.hourly,
    daily: payload.daily,
    fetched_at: new Date().toISOString(),
    source: "Open-Meteo"
  };
}

async function fetchOpenMeteo() {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: "54.27611",
    longitude: "28.76333",
    current: "temperature_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,wind_speed_10m",
    hourly: "snow_depth",
    timeformat: "unixtime",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
    precipitation_unit: "mm",
    timezone: "Europe/Minsk",
    forecast_days: "1"
  }).toString();

  const upstream = await fetch(url.toString(), { headers: { Accept: "application/json" } });
  if (!upstream.ok) throw new Error("Open-Meteo returned " + upstream.status);
  const payload = await upstream.json();
  const current = payload && payload.current;
  if (!current || !Number.isFinite(Number(current.temperature_2m)) || !Number.isFinite(Number(current.weather_code))) {
    throw new Error("Open-Meteo returned incomplete current conditions");
  }

  const hourlyTimes = payload.hourly && Array.isArray(payload.hourly.time) ? payload.hourly.time : [];
  const hourlySnowDepth = payload.hourly && Array.isArray(payload.hourly.snow_depth) ? payload.hourly.snow_depth : [];
  const currentTimestamp = Number(current.time);
  let snowDepthMeters = 0;
  if (Number.isFinite(currentTimestamp) && hourlyTimes.length && hourlySnowDepth.length) {
    let nearestIndex = 0;
    for (let index = 1; index < hourlyTimes.length; index += 1) {
      if (Math.abs(Number(hourlyTimes[index]) - currentTimestamp) < Math.abs(Number(hourlyTimes[nearestIndex]) - currentTimestamp)) nearestIndex = index;
    }
    snowDepthMeters = Number(hourlySnowDepth[nearestIndex]) || 0;
  }

  return {
    location: "Лошница",
    provider: "open-meteo",
    temperature_c: current.temperature_2m,
    apparent_temperature_c: current.apparent_temperature,
    weather_code: current.weather_code,
    is_day: current.is_day,
    precipitation_mm: current.precipitation || 0,
    rain_mm: current.rain || 0,
    showers_mm: current.showers || 0,
    snowfall_cm: current.snowfall || 0,
    snow_depth_cm: Math.max(0, snowDepthMeters * 100),
    cloud_cover_percent: current.cloud_cover,
    wind_speed_kmh: current.wind_speed_10m,
    updated_at: Number.isFinite(currentTimestamp) ? new Date(currentTimestamp * 1000).toISOString() : new Date().toISOString(),
    fetched_at: new Date().toISOString(),
    source: "Open-Meteo",
    is_stale: false
  };
}

async function fetchWeatherApi(apiKey) {
  if (!apiKey) throw new Error("WeatherAPI key is not configured");
  const url = new URL("https://api.weatherapi.com/v1/current.json");
  url.search = new URLSearchParams({ key: apiKey, q: LOCATION, aqi: "no" }).toString();
  const upstream = await fetch(url.toString(), { headers: { Accept: "application/json" } });
  if (!upstream.ok) throw new Error("WeatherAPI returned " + upstream.status);
  const payload = await upstream.json();
  const current = payload && payload.current;
  if (!current || !Number.isFinite(Number(current.temp_c)) || !Number.isFinite(Number(current.condition && current.condition.code))) {
    throw new Error("WeatherAPI returned incomplete current conditions");
  }
  const timestamp = Number(current.last_updated_epoch);
  return {
    location: "Лошница",
    provider: "weatherapi",
    temperature_c: current.temp_c,
    apparent_temperature_c: current.feelslike_c,
    weather_code: weatherApiCodeToWmo(current.condition.code),
    is_day: current.is_day,
    precipitation_mm: current.precip_mm || 0,
    rain_mm: current.precip_mm || 0,
    showers_mm: 0,
    snowfall_cm: 0,
    snow_depth_cm: Math.max(0, Number(current.snow_cm) || 0),
    cloud_cover_percent: current.cloud,
    wind_speed_kmh: current.wind_kph,
    updated_at: Number.isFinite(timestamp) ? new Date(timestamp * 1000).toISOString() : new Date().toISOString(),
    fetched_at: new Date().toISOString(),
    source: "WeatherAPI.com",
    is_stale: false
  };
}

export async function onRequestGet({ request, env = {} }) {
  if (new URL(request.url).searchParams.get("forecast") === "1") {
    try {
      const forecast = await fetchOpenMeteoForecast();
      return jsonResponse(forecast, 200, { "Cache-Control": "public, max-age=0, s-maxage=900, stale-while-revalidate=1800" });
    } catch {
      return jsonResponse({ unavailable: true, message: "Прогноз погоды временно недоступен" }, 503, { "Cache-Control": "no-store" });
    }
  }
  const origin = new URL(request.url).origin;
  const provider = String(env.WEATHER_PROVIDER || "open-meteo").toLowerCase() === "weatherapi"
    ? "weatherapi"
    : "open-meteo";
  const cache = caches.default;
  const currentKey = new Request(new URL("/__weather-cache/" + provider + "/current", origin));
  const staleKey = new Request(new URL("/__weather-cache/" + provider + "/stale", origin));
  const fresh = await cache.match(currentKey);
  if (fresh) return fresh;

  try {
    const data = provider === "weatherapi"
      ? await fetchWeatherApi(env.WEATHERAPI_KEY)
      : await fetchOpenMeteo();

    const response = jsonResponse(data, 200, provider === "weatherapi"
      ? { "Cache-Control": "public, max-age=0, s-maxage=1800, stale-while-revalidate=900" }
      : {});
    await cache.put(currentKey, response.clone());
    await cache.put(staleKey, new Response(JSON.stringify(data), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": provider === "weatherapi" ? "public, max-age=3600" : "public, max-age=86400"
      }
    }));
    return response;
  } catch {
    const stale = await cache.match(staleKey);
    if (stale) {
      const data = await stale.json();
      const fetchedAt = Date.parse(data.fetched_at || "");
      const age = Number.isFinite(fetchedAt) ? Date.now() - fetchedAt : Infinity;
      const maximumStaleAge = provider === "weatherapi" ? 55 * 60 * 1000 : 24 * 60 * 60 * 1000;
      if (age >= 0 && age <= maximumStaleAge) {
        return jsonResponse({ ...data, is_stale: true }, 200, {
          "Cache-Control": "public, max-age=0, s-maxage=300",
          "X-Weather-Status": "stale"
        });
      }
    }
    return jsonResponse({
      location: "Лошница",
      unavailable: true,
      provider,
      message: "Погодные данные временно недоступны"
    }, 503, { "Cache-Control": "no-store" });
  }
}
