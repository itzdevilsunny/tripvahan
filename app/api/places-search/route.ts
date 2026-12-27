import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export interface PlaceSuggestion {
  name: string;
  subtitle: string;
  displayName: string;
  lat: number;
  lng: number;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();

  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
      q
    )}&countrycodes=in&addressdetails=1&limit=6&accept-language=en`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": "Tripvahan/1.0 (https://tripvahan.vercel.app)",
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json({ results: [] }, { status: 502 });
    }

    const data = await res.json();
    if (!Array.isArray(data)) {
      return NextResponse.json({ results: [] });
    }

    const seen = new Set<string>();
    const results: PlaceSuggestion[] = [];

    for (const item of data) {
      const addr = item?.address || {};
      const primary =
        String(
          item?.name ||
            addr.city ||
            addr.town ||
            addr.village ||
            addr.county ||
            addr.state_district ||
            ""
        ).trim();
      if (!primary) continue;

      const subParts = [
        addr.city && addr.city !== primary ? addr.city : "",
        addr.state_district && addr.state_district !== primary ? addr.state_district : "",
        addr.state && addr.state !== primary ? addr.state : "",
      ].filter(Boolean);

      const subtitle = Array.from(new Set(subParts)).join(", ");
      const key = `${primary.toLowerCase()}|${subtitle.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      results.push({
        name: primary,
        subtitle,
        displayName: subtitle ? `${primary}, ${subtitle}` : primary,
        lat: Number(item.lat),
        lng: Number(item.lon),
      });
    }

    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [] }, { status: 502 });
  }
}
