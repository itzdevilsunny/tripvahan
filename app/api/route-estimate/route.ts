import { NextResponse } from "next/server";

interface GeocodeResult {
  lat: number;
  lon: number;
  display_name: string;
}

async function geocodeLocation(query: string): Promise<GeocodeResult | null> {
  try {
    const cleanQuery = encodeURIComponent(query.trim());
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${cleanQuery}&format=json&limit=1`,
      {
        headers: {
          "User-Agent": "Tripvahan-TravelApp/1.0",
        },
        next: { revalidate: 3600 },
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.length > 0) {
      const lat = parseFloat(data[0].lat);
      const lon = parseFloat(data[0].lon);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          lat,
          lon,
          display_name: data[0].display_name,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

// Great-circle road-adjusted distance estimate in km when OSRM is unreachable
function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 1.25);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { origin, destination, stops = [] } = body;

    if (!origin || !destination) {
      return NextResponse.json(
        { error: "Origin and destination are required" },
        { status: 400 }
      );
    }

    const originGeo = await geocodeLocation(String(origin));
    const destGeo = await geocodeLocation(String(destination));

    if (!originGeo || !destGeo) {
      return NextResponse.json({
        distance_km: null,
        duration_hours: null,
        formatted_duration: null,
        origin_coords: originGeo ? [originGeo.lat, originGeo.lon] : null,
        destination_coords: destGeo ? [destGeo.lat, destGeo.lon] : null,
        stop_coords: [],
        geometry: [],
        source: "geocoding_unresolved",
        message: "Could not geocode specific addresses accurately. Please verify location names.",
      });
    }

    // Best-effort geocoding for up to 5 intermediate stops (skip unresolved stops honestly)
    const cleanStops = Array.isArray(stops)
      ? stops
          .map((s) => String(s || "").trim())
          .filter(Boolean)
          .slice(0, 5)
      : [];

    const stopCoords: Array<{ name: string; coords: [number, number]; display_name: string }> = [];
    for (const stopName of cleanStops) {
      const geo = await geocodeLocation(stopName);
      if (geo) {
        stopCoords.push({
          name: stopName,
          coords: [geo.lat, geo.lon],
          display_name: geo.display_name,
        });
      }
    }

    // Build OSRM waypoints list: origin -> resolved stops -> destination
    const waypointPoints: Array<[number, number]> = [
      [originGeo.lon, originGeo.lat],
      ...stopCoords.map((s): [number, number] => [s.coords[1], s.coords[0]]),
      [destGeo.lon, destGeo.lat],
    ];
    const osrmCoordsPath = waypointPoints.map(([lon, lat]) => `${lon},${lat}`).join(";");

    let drivingDistanceKm: number | null = null;
    let drivingDurationHours: number | null = null;
    let geometry: Array<[number, number]> = [];
    let source: "osrm_routing" | "haversine_estimate" = "haversine_estimate";

    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${osrmCoordsPath}?overview=full&geometries=geojson`;
      const osrmRes = await fetch(osrmUrl, { next: { revalidate: 3600 } });
      if (osrmRes.ok) {
        const osrmData = await osrmRes.json();
        if (osrmData.routes && osrmData.routes.length > 0) {
          const route = osrmData.routes[0];
          drivingDistanceKm = Math.round(route.distance / 1000);
          drivingDurationHours = Math.round((route.duration / 3600) * 10) / 10;
          if (route.geometry?.coordinates && Array.isArray(route.geometry.coordinates)) {
            // Convert GeoJSON [lon, lat] -> Leaflet [lat, lon]
            geometry = route.geometry.coordinates
              .filter((c: unknown): c is [number, number] => Array.isArray(c) && c.length >= 2)
              .map(([lon, lat]: [number, number]) => [lat, lon]);
          }
          source = "osrm_routing";
        }
      }
    } catch {
      // OSRM down or unreachable — fall back honestly to Haversine estimate below
    }

    if (!drivingDistanceKm) {
      let total = 0;
      for (let i = 0; i < waypointPoints.length - 1; i++) {
        total += haversineDistanceKm(
          waypointPoints[i][1],
          waypointPoints[i][0],
          waypointPoints[i + 1][1],
          waypointPoints[i + 1][0]
        );
      }
      drivingDistanceKm = total;
      drivingDurationHours = Math.round((drivingDistanceKm / 60) * 10) / 10;
      source = "haversine_estimate";
    }

    const safeDuration = drivingDurationHours ?? drivingDistanceKm / 60;
    const hours = Math.floor(safeDuration);
    const minutes = Math.round((safeDuration - hours) * 60);
    const formatted_duration = `${hours}h ${minutes > 0 ? `${minutes}m` : ""}`.trim();

    return NextResponse.json({
      distance_km: drivingDistanceKm,
      duration_hours: safeDuration,
      formatted_duration,
      origin_resolved: originGeo.display_name,
      destination_resolved: destGeo.display_name,
      origin_coords: [originGeo.lat, originGeo.lon] as [number, number],
      destination_coords: [destGeo.lat, destGeo.lon] as [number, number],
      stop_coords: stopCoords,
      geometry,
      source,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to calculate route" },
      { status: 500 }
    );
  }
}
