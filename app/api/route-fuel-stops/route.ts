import { NextResponse } from "next/server";

export interface HighwayStopResult {
  id: string;
  name: string;
  kind: "fuel" | "cng" | "ev";
  lat: number;
  lng: number;
  brand?: string;
  mapsUrl: string;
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
 * GET /api/route-fuel-stops?origin=Delhi&destination=Agra&type=all
 * Queries real OpenStreetMap Overpass API nodes near the route midpoint.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const origin = (url.searchParams.get("origin") || "").trim();
    const destination = (url.searchParams.get("destination") || "").trim();
    const type = (url.searchParams.get("type") || "all").toLowerCase();

    if (!origin || !destination) {
      return NextResponse.json(
        { error: "Both origin and destination are required." },
        { status: 400 }
      );
    }

    const [oCoords, dCoords] = await Promise.all([
      geocodeIndia(origin).catch(() => null),
      geocodeIndia(destination).catch(() => null),
    ]);

    if (!oCoords || !dCoords) {
      return NextResponse.json(
        { error: "Could not geocode origin/destination to search highway stops." },
        { status: 503 }
      );
    }

    const midLat = (oCoords.lat + dCoords.lat) / 2;
    const midLng = (oCoords.lng + dCoords.lng) / 2;
    const radiusM = 18000;

    let filterBlock = `
      node["amenity"="fuel"](around:${radiusM},${midLat},${midLng});
      node["amenity"="charging_station"](around:${radiusM},${midLat},${midLng});
    `;
    if (type === "cng") {
      filterBlock = `node["amenity"="fuel"]["fuel:cng"="yes"](around:${radiusM},${midLat},${midLng});`;
    } else if (type === "ev") {
      filterBlock = `node["amenity"="charging_station"](around:${radiusM},${midLat},${midLng});`;
    } else if (type === "fuel") {
      filterBlock = `node["amenity"="fuel"](around:${radiusM},${midLat},${midLng});`;
    }

    const overpassQuery = `[out:json][timeout:8];(${filterBlock});out body 24;`;
    const oRes = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Tripvahan/1.0 (https://tripvahan.vercel.app)",
      },
      body: `data=${encodeURIComponent(overpassQuery)}`,
      signal: AbortSignal.timeout(9000),
      cache: "no-store",
    });

    if (!oRes.ok) {
      return NextResponse.json(
        { error: "OpenStreetMap Overpass API is busy right now. Please try again in a moment." },
        { status: 503 }
      );
    }

    const json = await oRes.json();
    const elements = Array.isArray(json?.elements) ? json.elements : [];

    const stops: HighwayStopResult[] = elements
      .filter((el: any) => Number.isFinite(Number(el.lat)) && Number.isFinite(Number(el.lon)))
      .slice(0, 20)
      .map((el: any) => {
        const tags = el.tags || {};
        const isEv = tags.amenity === "charging_station";
        const isCng = tags["fuel:cng"] === "yes";
        const kind: "fuel" | "cng" | "ev" = isEv ? "ev" : isCng ? "cng" : "fuel";
        const name =
          tags.name ||
          tags.brand ||
          (isEv ? "EV Charging Station" : isCng ? "CNG Fuel Station" : "Fuel Station");
        const lat = Number(el.lat);
        const lng = Number(el.lon);
        return {
          id: `${el.type || "n"}-${el.id}`,
          name,
          kind,
          lat,
          lng,
          brand: tags.brand || tags.operator || undefined,
          mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
        };
      });

    return NextResponse.json({
      success: true,
      source: "OpenStreetMap Overpass",
      center: { lat: midLat, lng: midLng },
      stops,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        error:
          err?.name === "TimeoutError"
            ? "Overpass query timed out. Please retry."
            : err?.message || "Failed to fetch highway stops.",
      },
      { status: 503 }
    );
  }
}
