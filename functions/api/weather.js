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

export async function onRequestGet({ request }) {
  const origin = new URL(request.url).origin;
  const WEATHER_CACHE_KEY = new Request(new URL("/__weather-cache/current", origin));
  const WEATHER_STALE_KEY = new Request(new URL("/__weather-cache/stale", origin));
  const cache = caches.default;
  const fresh = await cache.match(WEATHER_CACHE_KEY);
  if (fresh) return fresh;

  try {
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

    const upstream = await fetch(url.toString(), {
      headers: { Accept: "application/json" }
    });
    if (!upstream.ok) throw new Error("Weather provider returned " + upstream.status);

    const payload = await upstream.json();
    const current = payload && payload.current;
    if (!current || !Number.isFinite(current.temperature_2m) || !Number.isFinite(current.weather_code)) {
      throw new Error("Weather provider returned incomplete current conditions");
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

    const data = {
      location: "Лошница",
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

    const response = jsonResponse(data);
    await cache.put(WEATHER_CACHE_KEY, response.clone());
    await cache.put(WEATHER_STALE_KEY, new Response(JSON.stringify(data), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=86400"
      }
    }));
    return response;
  } catch {
    const stale = await cache.match(WEATHER_STALE_KEY);
    if (stale) {
      const data = await stale.json();
      return jsonResponse({ ...data, is_stale: true }, 200, {
        "Cache-Control": "public, max-age=0, s-maxage=300",
        "X-Weather-Status": "stale"
      });
    }
    return jsonResponse({
      location: "Лошница",
      unavailable: true,
      message: "Погодные данные временно недоступны"
    }, 503, { "Cache-Control": "no-store" });
  }
}
