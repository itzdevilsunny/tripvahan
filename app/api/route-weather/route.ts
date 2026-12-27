import { NextResponse } from "next/server";

interface WaypointWeather {
  place: string;
  lat: number;
  lng: number;
  temperatureC: number;
  windSpeedKmh: number;
  precipitationMm: number;
  visibilityM: number | null;
  weatherCode: number;
  condition: string;
  severity: "clear" | "caution" | "warning";
  advisory: string;
}

function describeWmoCode(code: number): string {
  if (code === 0) return "Clear sky";
  if (code <= 3) return "Partly cloudy";
  if (code === 45 || code === 48) return "Fog / Mist";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow / Hill freeze";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code >= 85 && code <= 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return "Variable weather";
}

function classifyAdvisory(params: {
  code: number;
  tempC: number;
  windKmh: number;
  precipMm: number;
  visibilityM: number | null;
}): { severity: "clear" | "caution" | "warning"; advisory: string } {
  const { code, tempC, windKmh, precipMm, visibilityM } = params;

  if (code >= 95 || precipMm >= 10 || (code >= 65 && code <= 67) || code >= 82) {
    return {
      severity: "warning",
      advisory: "Heavy rain / thunderstorm — expect slower highway speeds & waterlogging.",
    };
  }
  if (code === 45 || code === 48 || (visibilityM !== null && visibilityM < 1500)) {
    return {
      severity: "warning",
      advisory: "Fog / low visibility — keep fog lights on and avoid night overtaking.",
    };
  }
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86) || tempC <= 2) {
    return {
      severity: "warning",
      advisory: "Cold / mountain weather — verify heater, brakes & hill road advisories.",
    };
  }
  if (tempC >= 40) {
    return {
      severity: "caution",
      advisory: "Extreme heat — carry drinking water and inspect coolant/tyre pressure.",
    };
  }
  if (precipMm >= 1 || (code >= 51 && code <= 63) || (code >= 80 && code <= 81)) {
    return {
      severity: "caution",
      advisory: "Light to moderate rain — allow extra braking distance.",
    };
  }
  if (windKmh >= 40) {
    return {
      severity: "caution",
      advisory: "Strong crosswinds — drive carefully on open expressways & bridges.",
    };
  }
  return {
    severity: "clear",
    advisory: "Normal highway driving conditions reported.",
  };
}

async function geocodeIndia(place: string): Promise<{ lat: number; lng: number } | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(
    place
  )}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Tripvahan/1.0 (https://tripvahan.vercel.app)" },
    signal: AbortSignal.timeout(6000),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const lat = Number(rows[0].lat);
  const lng = Number(rows[0].lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

/**
 * GET /api/route-weather?places=Delhi,Agra,Jaipur
 * Fetches real live weather via Open-Meteo for up to 5 route waypoints.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const rawPlaces = (url.searchParams.get("places") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const uniquePlaces = Array.from(new Set(rawPlaces)).slice(0, 5);
    if (uniquePlaces.length === 0) {
      return NextResponse.json(
        { error: "Provide at least one place via ?places=Origin,Destination" },
        { status: 400 }
      );
    }

    const results: WaypointWeather[] = [];
    for (const place of uniquePlaces) {
      const coords = await geocodeIndia(place).catch(() => null);
      if (!coords) continue;

      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&current=temperature_2m,precipitation,weather_code,wind_speed_10m,visibility&timezone=Asia%2FKolkata`;
      const wRes = await fetch(weatherUrl, {
        signal: AbortSignal.timeout(7000),
        cache: "no-store",
      }).catch(() => null);

      if (!wRes || !wRes.ok) continue;
      const wJson = await wRes.json();
      const cur = wJson?.current;
      if (!cur) continue;

      const temperatureC = Number(cur.temperature_2m ?? 0);
      const windSpeedKmh = Number(cur.wind_speed_10m ?? 0);
      const precipitationMm = Number(cur.precipitation ?? 0);
      const visibilityM =
        cur.visibility !== null && cur.visibility !== undefined
          ? Number(cur.visibility)
          : null;
      const weatherCode = Number(cur.weather_code ?? 0);
      const { severity, advisory } = classifyAdvisory({
        code: weatherCode,
        tempC: temperatureC,
        windKmh: windSpeedKmh,
        precipMm: precipitationMm,
        visibilityM,
      });

      results.push({
        place,
        lat: coords.lat,
        lng: coords.lng,
        temperatureC: Math.round(temperatureC * 10) / 10,
        windSpeedKmh: Math.round(windSpeedKmh),
        precipitationMm: Math.round(precipitationMm * 10) / 10,
        visibilityM: visibilityM !== null ? Math.round(visibilityM) : null,
        weatherCode,
        condition: describeWmoCode(weatherCode),
        severity,
        advisory,
      });
    }

    if (results.length === 0) {
      return NextResponse.json(
        { error: "Live weather data unavailable for the entered places right now." },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      source: "Open-Meteo Live Weather",
      fetched_at: new Date().toISOString(),
      waypoints: results,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to fetch live route weather" },
      { status: 500 }
    );
  }
}
