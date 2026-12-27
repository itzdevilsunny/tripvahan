import { NextRequest, NextResponse } from "next/server";
import { encodePlusCode, encodeShortPlusCode } from "@/lib/plusCode";

export const runtime = "nodejs";

function pickFirst(...values: Array<string | undefined | null>): string {
  for (const v of values) {
    if (typeof v === "string" && v.trim().length > 0) return v.trim();
  }
  return "";
}

function dedupeParts(parts: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const clean = p.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const latRaw = searchParams.get("lat");
  const lngRaw = searchParams.get("lng");

  const lat = Number(latRaw);
  const lng = Number(lngRaw);

  if (
    !latRaw ||
    !lngRaw ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json(
      { error: "Valid lat and lng query parameters are required." },
      { status: 400 }
    );
  }

  const plusCode = encodePlusCode(lat, lng);
  const shortPlusCode = encodeShortPlusCode(lat, lng);

  try {
    const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(6)
    )}&lon=${encodeURIComponent(lng.toFixed(6))}&zoom=18&addressdetails=1&accept-language=en`;

    const res = await fetch(nominatimUrl, {
      headers: {
        "User-Agent": "Tripvahan/1.0 (https://tripvahan.vercel.app)",
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Reverse geocoding service unavailable.", plusCode, shortPlusCode },
        { status: 502 }
      );
    }

    const data = await res.json();
    const addr = data?.address || {};

    const streetLine = pickFirst(addr.amenity, addr.building, addr.house_number && addr.road ? `${addr.house_number} ${addr.road}` : "", addr.road);
    const areaLine = pickFirst(addr.neighbourhood, addr.suburb, addr.quarter, addr.residential, addr.city_district);
    const city = pickFirst(addr.city, addr.town, addr.village, addr.county, addr.state_district);
    const state = pickFirst(addr.state);
    const postcode = pickFirst(addr.postcode);

    const cityState = dedupeParts([city, state]).join(", ");
    const sameCityState =
      Boolean(city && state) && city.trim().toLowerCase() === state.trim().toLowerCase();
    const locationParts = dedupeParts([
      streetLine,
      areaLine,
      sameCityState ? "" : city,
      state && postcode ? `${state} ${postcode}` : pickFirst(state, postcode),
    ]);

    const shortLabel = cityState ? `${shortPlusCode} ${cityState}` : shortPlusCode;
    const formattedAddress =
      locationParts.length > 0
        ? `${shortPlusCode}, ${locationParts.join(", ")}`
        : typeof data?.display_name === "string" && data.display_name.trim()
        ? `${shortPlusCode}, ${data.display_name.trim()}`
        : shortLabel;

    return NextResponse.json({
      address: formattedAddress,
      shortLabel,
      plusCode,
      shortPlusCode,
      city,
      state,
      postcode,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to resolve live address.", plusCode, shortPlusCode },
      { status: 502 }
    );
  }
}
