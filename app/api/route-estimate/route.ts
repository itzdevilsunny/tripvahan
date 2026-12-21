import { NextResponse } from "next/server";
import {
  formatDurationHours,
  haversineRoadEstimateKm,
  orderStopsAlongCorridor,
} from "@/lib/routeUtils";

export const dynamic = "force-dynamic";

interface GeocodeResult {
  lat: number;
  lon: number;
  display_name: string;
}

async function fetchNominatim(query: string): Promise<GeocodeResult | null> {
  try {
    const cleanQuery = encodeURIComponent(query.trim());
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${cleanQuery}&format=json&limit=1&countrycodes=in`,
      {
        headers: {
          "User-Agent": "Tripvahan-TravelApp/1.0 (route-estimate)",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      const lat = parseFloat(data[0].lat);
      const lon = parseFloat(data[0].lon);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          lat,
          lon,
          display_name: String(data[0].display_name || query),
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Geocodes Indian locations reliably.
 * If a combined label like "Agra & Taj Mahal" fails, tries its cleaner parts.
 */
async function geocodeLocation(rawQuery: string): Promise<GeocodeResult | null> {
  const query = rawQuery.trim();
  if (!query) return null;

  const variants: string[] = [];
  const withIndia = /india/i.test(query) ? query : `${query}, India`;
  variants.push(withIndia);

  if (query.includes("&")) {
    const parts = query.split("&").map((p) => p.trim()).filter(Boolean);
    // Prefer specific landmark part or city part
    for (const part of parts) {
      variants.push(/india/i.test(part) ? part : `${part}, India`);
    }
  }
  if (query.includes("(")) {
    const stripped = query.replace(/\(.*?\)/g, "").trim();
    if (stripped) variants.push(`${stripped}, India`);
  }

  const seen = new Set<string>();
  for (const variant of variants) {
    const key = variant.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const geo = await fetchNominatim(variant);
    if (geo) return geo;
  }
  return null;
}

export async function GET() {
  return NextResponse.json(
    {
      error: "Method not allowed",
      message: "Use POST /api/route-estimate with { origin, destination, stops }.",
    },
    { status: 405 }
  );
}

export async function POST(req: Request) {
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        {
          error: "Invalid JSON request body",
          message: "Please provide valid JSON with origin and destination.",
        },
        { status: 400 }
      );
    }

    const origin = String(body?.origin || "").trim();
    const destination = String(body?.destination || "").trim();
    const stops = body?.stops;

    if (!origin || !destination) {
      return NextResponse.json(
        {
          error: "Origin and destination are required",
          message: "Please enter both a pickup city and a destination city.",
        },
        { status: 400 }
      );
    }

    const [originGeo, destGeo] = await Promise.all([
      geocodeLocation(origin),
      geocodeLocation(destination),
    ]);

    if (!originGeo || !destGeo) {
      return NextResponse.json({
        distance_km: null,
        duration_hours: null,
        formatted_duration: null,
        origin_coords: originGeo ? [originGeo.lat, originGeo.lon] : null,
        destination_coords: destGeo ? [destGeo.lat, destGeo.lon] : null,
        stop_coords: [],
        unresolved_stops: [],
        legs: [],
        recommended_stop_order: [],
        is_order_recommended: true,
        geometry: [],
        source: "geocoding_unresolved",
        message:
          "Could not locate one or both cities on OpenStreetMap. Please check the spelling of pickup and destination.",
      });
    }

    // Best-effort geocoding for up to 6 intermediate stops
    const cleanStops = Array.isArray(stops)
      ? stops
          .map((s) => String(s || "").trim())
          .filter(Boolean)
          .slice(0, 6)
      : [];

    const stopResults = await Promise.all(
      cleanStops.map(async (stopName) => {
        const geo = await geocodeLocation(stopName);
        return { stopName, geo };
      })
    );

    const resolvedStops: Array<{
      name: string;
      coords: [number, number];
      display_name: string;
    }> = [];
    const unresolvedStops: string[] = [];

    for (const item of stopResults) {
      if (item.geo) {
        resolvedStops.push({
          name: item.stopName,
          coords: [item.geo.lat, item.geo.lon],
          display_name: item.geo.display_name,
        });
      } else {
        unresolvedStops.push(item.stopName);
      }
    }

    // Compute recommended pickup -> destination order along the corridor
    const originCoords: [number, number] = [originGeo.lat, originGeo.lon];
    const destCoords: [number, number] = [destGeo.lat, destGeo.lon];
    const recommendedStops = orderStopsAlongCorridor(originCoords, destCoords, resolvedStops);
    const recommendedOrderNames = recommendedStops.map((s) => s.name);
    const currentOrderNames = resolvedStops.map((s) => s.name);
    const isOrderRecommended = currentOrderNames.every(
      (name, idx) => name === recommendedOrderNames[idx]
    );

    // Build ordered waypoints for OSRM: origin -> resolved stops (as currently ordered) -> destination
    const waypointLabels = [origin, ...resolvedStops.map((s) => s.name), destination];
    const waypointPoints: Array<[number, number]> = [
      [originGeo.lon, originGeo.lat],
      ...resolvedStops.map((s): [number, number] => [s.coords[1], s.coords[0]]),
      [destGeo.lon, destGeo.lat],
    ];
    const osrmCoordsPath = waypointPoints.map(([lon, lat]) => `${lon},${lat}`).join(";");

    let drivingDistanceKm: number | null = null;
    let drivingDurationHours: number | null = null;
    let geometry: Array<[number, number]> = [];
    let legs: Array<{
      from: string;
      to: string;
      distance_km: number;
      duration_hours: number;
      formatted_duration: string;
    }> = [];
    let source: "osrm_routing" | "haversine_estimate" = "haversine_estimate";

    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${osrmCoordsPath}?overview=full&geometries=geojson&steps=false`;
      const osrmRes = await fetch(osrmUrl, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (osrmRes.ok) {
        const osrmData = await osrmRes.json();
        if (Array.isArray(osrmData.routes) && osrmData.routes.length > 0) {
          const route = osrmData.routes[0];
          drivingDistanceKm = Math.round(route.distance / 1000);
          drivingDurationHours = Math.round((route.duration / 3600) * 10) / 10;

          if (Array.isArray(route.legs)) {
            legs = route.legs.map((leg: any, idx: number) => {
              const legKm = Math.round((Number(leg.distance) || 0) / 1000);
              const legHrs = Math.round(((Number(leg.duration) || 0) / 3600) * 10) / 10;
              return {
                from: waypointLabels[idx] || `Point ${idx + 1}`,
                to: waypointLabels[idx + 1] || `Point ${idx + 2}`,
                distance_km: legKm,
                duration_hours: legHrs,
                formatted_duration: formatDurationHours(legHrs),
              };
            });
          }

          if (route.geometry?.coordinates && Array.isArray(route.geometry.coordinates)) {
            geometry = route.geometry.coordinates
              .filter((c: unknown): c is [number, number] => Array.isArray(c) && c.length >= 2)
              .map(([lon, lat]: [number, number]) => [lat, lon]);
          }
          source = "osrm_routing";
        }
      }
    } catch {
      // OSRM unreachable — fall back honestly to road-adjusted Haversine estimate below
    }

    if (!drivingDistanceKm || legs.length === 0) {
      let total = 0;
      legs = [];
      for (let i = 0; i < waypointPoints.length - 1; i++) {
        const legKm = haversineRoadEstimateKm(
          waypointPoints[i][1],
          waypointPoints[i][0],
          waypointPoints[i + 1][1],
          waypointPoints[i + 1][0]
        );
        const legHrs = Math.round((legKm / 60) * 10) / 10;
        total += legKm;
        legs.push({
          from: waypointLabels[i],
          to: waypointLabels[i + 1],
          distance_km: legKm,
          duration_hours: legHrs,
          formatted_duration: formatDurationHours(legHrs),
        });
      }
      drivingDistanceKm = total;
      drivingDurationHours = Math.round((drivingDistanceKm / 60) * 10) / 10;
      source = "haversine_estimate";
    }

    // Attach cumulative distance from pickup & leg distance to each stop
    let cumulativeKm = 0;
    const enrichedStops = resolvedStops.map((stop, idx) => {
      const leg = legs[idx];
      const legKm = leg?.distance_km ?? 0;
      cumulativeKm += legKm;
      return {
        ...stop,
        leg_distance_km: legKm,
        distance_from_pickup_km: cumulativeKm,
        leg_duration: leg?.formatted_duration || "",
      };
    });

    const safeDuration = drivingDurationHours ?? drivingDistanceKm / 60;
    const formatted_duration = formatDurationHours(safeDuration);

    return NextResponse.json({
      distance_km: drivingDistanceKm,
      duration_hours: safeDuration,
      formatted_duration,
      origin_resolved: originGeo.display_name,
      destination_resolved: destGeo.display_name,
      origin_coords: originCoords,
      destination_coords: destCoords,
      stop_coords: enrichedStops,
      unresolved_stops: unresolvedStops,
      legs,
      recommended_stop_order: recommendedOrderNames,
      is_order_recommended: isOrderRecommended,
      geometry,
      source,
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        error: error?.message || "Failed to calculate route",
        message: "Route calculation encountered an unexpected error. Please try again.",
      },
      { status: 500 }
    );
  }
}
