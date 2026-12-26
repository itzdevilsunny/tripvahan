import { NextResponse } from "next/server";
import {
  VehicleRateCard,
  estimateTollsAndPermits,
  formatDurationHours,
  haversineRoadEstimateKm,
  lookupKnownIndianCoords,
  orderStopsAlongCorridor,
} from "@/lib/routeUtils";

export const dynamic = "force-dynamic";

interface GeocodeResult {
  lat: number;
  lon: number;
  display_name: string;
  via: "nominatim_live" | "cache" | "known_fallback";
}

// In-memory TTL cache (6 hours) to reduce load on public Nominatim from shared egress IPs
const GEOCODE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const GEOCODE_CACHE_MAX_SIZE = 500;
const geocodeCache = new Map<string, { value: GeocodeResult; expiresAt: number }>();

function getCachedGeocode(key: string): GeocodeResult | null {
  const hit = geocodeCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    geocodeCache.delete(key);
    return null;
  }
  return { ...hit.value, via: "cache" };
}

function setCachedGeocode(key: string, value: Omit<GeocodeResult, "via">): void {
  if (geocodeCache.size >= GEOCODE_CACHE_MAX_SIZE) {
    const oldestKey = geocodeCache.keys().next().value;
    if (oldestKey) geocodeCache.delete(oldestKey);
  }
  geocodeCache.set(key, {
    value: { ...value, via: "nominatim_live" },
    expiresAt: Date.now() + GEOCODE_CACHE_TTL_MS,
  });
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchNominatimWithRetry(
  query: string
): Promise<{ result: GeocodeResult | null; rateLimited: boolean; timedOut: boolean }> {
  const cleanQuery = encodeURIComponent(query.trim());
  const url = `https://nominatim.openstreetmap.org/search?q=${cleanQuery}&format=json&limit=1&countrycodes=in`;
  let rateLimited = false;
  let timedOut = false;

  // Bounded retries (2 attempts total) with brief backoff on 429 / 5xx / network timeout
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Tripvahan-TravelApp/1.0 (https://tripvahan.vercel.app)",
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(6500),
      });

      if (res.status === 429) {
        rateLimited = true;
        if (attempt === 0) {
          await delay(350);
          continue;
        }
        return { result: null, rateLimited, timedOut };
      }

      if (res.status >= 500) {
        if (attempt === 0) {
          await delay(300);
          continue;
        }
        return { result: null, rateLimited, timedOut };
      }

      if (!res.ok) {
        return { result: null, rateLimited, timedOut };
      }

      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lon = parseFloat(data[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          return {
            result: {
              lat,
              lon,
              display_name: String(data[0].display_name || query),
              via: "nominatim_live",
            },
            rateLimited,
            timedOut,
          };
        }
      }
      return { result: null, rateLimited, timedOut };
    } catch (err: any) {
      if (err?.name === "TimeoutError" || err?.name === "AbortError") {
        timedOut = true;
      }
      if (attempt === 0) {
        await delay(250);
        continue;
      }
    }
  }

  return { result: null, rateLimited, timedOut };
}

/**
 * Geocodes Indian locations reliably with:
 * 1) In-memory TTL cache
 * 2) Bounded Nominatim retry/backoff (countrycodes=in + '&' landmark fallback)
 * 3) Last-resort coordinate fallback for well-known Indian metros / Golden Triangle stops
 */
async function geocodeLocation(
  rawQuery: string
): Promise<{ result: GeocodeResult | null; rateLimited: boolean; timedOut: boolean }> {
  const query = rawQuery.trim();
  if (!query) return { result: null, rateLimited: false, timedOut: false };

  const cacheKey = query.toLowerCase();
  const cached = getCachedGeocode(cacheKey);
  if (cached) {
    return { result: cached, rateLimited: false, timedOut: false };
  }

  const variants: string[] = [];
  const withIndia = /india/i.test(query) ? query : `${query}, India`;
  variants.push(withIndia);

  if (query.includes("&")) {
    const parts = query.split("&").map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      variants.push(/india/i.test(part) ? part : `${part}, India`);
    }
  }
  if (query.includes("(")) {
    const stripped = query.replace(/\(.*?\)/g, "").trim();
    if (stripped) variants.push(`${stripped}, India`);
  }

  let anyRateLimited = false;
  let anyTimedOut = false;
  const seen = new Set<string>();

  for (const variant of variants) {
    const key = variant.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const { result, rateLimited, timedOut } = await fetchNominatimWithRetry(variant);
    if (rateLimited) anyRateLimited = true;
    if (timedOut) anyTimedOut = true;

    if (result) {
      setCachedGeocode(cacheKey, {
        lat: result.lat,
        lon: result.lon,
        display_name: result.display_name,
      });
      return { result, rateLimited: anyRateLimited, timedOut: anyTimedOut };
    }

    // If explicitly rate-limited by Nominatim, skip extra variant hammering and fall back immediately
    if (rateLimited) break;
  }

  // Last-resort fallback for well-known Indian metros & Golden Triangle / Rajasthan / UP stops
  const known = lookupKnownIndianCoords(query);
  if (known) {
    return {
      result: {
        lat: known.lat,
        lon: known.lon,
        display_name: known.display_name,
        via: "known_fallback",
      },
      rateLimited: anyRateLimited,
      timedOut: anyTimedOut,
    };
  }

  return { result: null, rateLimited: anyRateLimited, timedOut: anyTimedOut };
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

    const [originRes, destRes] = await Promise.all([
      geocodeLocation(origin),
      geocodeLocation(destination),
    ]);

    const originGeo = originRes.result;
    const destGeo = destRes.result;
    let usedFallbackCoords =
      originGeo?.via === "known_fallback" || destGeo?.via === "known_fallback";
    let anyRateLimited = originRes.rateLimited || destRes.rateLimited;
    let anyTimedOut = originRes.timedOut || destRes.timedOut;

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
        geocoding_source: anyRateLimited
          ? "rate_limited"
          : anyTimedOut
          ? "timeout"
          : "unresolved",
        message: anyRateLimited
          ? "Geocoding service is temporarily rate-limited. Please retry shortly or enter a major Indian city name."
          : "Could not locate one or both cities on OpenStreetMap. Please check the spelling of pickup and destination.",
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
        const res = await geocodeLocation(stopName);
        return { stopName, res };
      })
    );

    const resolvedStops: Array<{
      name: string;
      coords: [number, number];
      display_name: string;
    }> = [];
    const unresolvedStops: string[] = [];

    for (const item of stopResults) {
      if (item.res.rateLimited) anyRateLimited = true;
      if (item.res.timedOut) anyTimedOut = true;
      if (item.res.result) {
        if (item.res.result.via === "known_fallback") usedFallbackCoords = true;
        resolvedStops.push({
          name: item.stopName,
          coords: [item.res.result.lat, item.res.result.lon],
          display_name: item.res.result.display_name,
        });
      } else {
        unresolvedStops.push(item.stopName);
      }
    }

    const geocodingSource: "nominatim_live" | "cache" | "known_fallback" = usedFallbackCoords
      ? "known_fallback"
      : originGeo.via === "cache" && destGeo.via === "cache"
      ? "cache"
      : "nominatim_live";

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

    const placeDisplayNames = [
      originGeo.display_name,
      ...resolvedStops.map((s) => s.display_name || s.name),
      destGeo.display_name,
    ];
    const tiers: VehicleRateCard["id"][] = ["sedan", "suv", "tempo", "coach"];
    const toll_permit_by_tier = Object.fromEntries(
      tiers.map((tier) => [
        tier,
        estimateTollsAndPermits({
          placeDisplayNames,
          oneWayDistanceKm: drivingDistanceKm,
          isRoundTrip: false,
          tier,
        }),
      ])
    );
    const states_visited = toll_permit_by_tier.sedan.states_visited;
    const crossed_states = toll_permit_by_tier.sedan.crossed_states;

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
      states_visited,
      crossed_states,
      toll_permit_by_tier,
      source,
      geocoding_source: geocodingSource,
      ...(anyRateLimited ? { nominatim_rate_limited: true } : {}),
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
