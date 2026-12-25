import { Quotation, TripRequest } from "@/lib/types";

export function buildPlanShareText(params: {
  origin: string;
  destination: string;
  stops?: string[];
  circuitType?: string;
  startDate?: string;
  endDate?: string;
  duration?: string;
  travellersCount: number;
  luggageBags?: number;
  distanceKm?: number;
  matchedVehicle?: string;
  estimateMin?: number;
  estimateMax?: number;
}): string {
  const routeChain = [params.origin, ...(params.stops || []), params.destination]
    .filter(Boolean)
    .join(" → ");
  const lines = [
    `*Tripvahan Group Trip Plan*`,
    `Route: ${routeChain || `${params.origin} → ${params.destination}`}`,
    ...(params.circuitType ? [`Type: ${params.circuitType}`] : []),
    ...(params.startDate
      ? [
          `Dates: ${params.startDate}${params.endDate ? ` to ${params.endDate}` : ""}${
            params.duration ? ` (${params.duration})` : ""
          }`,
        ]
      : params.duration
      ? [`Duration: ${params.duration}`]
      : []),
    `Group: ${params.travellersCount} travellers${
      params.luggageBags ? ` · ${params.luggageBags} bags` : ""
    }`,
    ...(params.matchedVehicle ? [`Suggested Cab: ${params.matchedVehicle}`] : []),
    ...(params.distanceKm && params.distanceKm > 0
      ? [`Distance: ~${Math.round(params.distanceKm)} km (one-way corridor)`]
      : []),
    ...(params.estimateMin && params.estimateMax && params.estimateMax > 0
      ? [
          `Partner Est. Range: ₹${Math.round(params.estimateMin).toLocaleString(
            "en-IN"
          )} – ₹${Math.round(params.estimateMax).toLocaleString("en-IN")}`,
        ]
      : []),
    ``,
    `Let's confirm dates & group count before requesting binding yellow-plate fleet quotes.`,
  ];
  return lines.join("\n");
}

export function buildOffersShareText(params: {
  tripRequest: TripRequest;
  quotes: Quotation[];
  shortlistedCount?: number;
}): string {
  const { tripRequest, quotes, shortlistedCount } = params;
  const pax = Math.max(1, tripRequest.travellers_count || 1);
  const topQuotes = quotes.slice(0, 4);
  const headerLabel =
    shortlistedCount && shortlistedCount > 0
      ? `Shortlisted Quotes (${shortlistedCount})`
      : `Available Fleet Quotes (${quotes.length})`;

  const lines = [
    `*Tripvahan ${headerLabel}*`,
    `Trip: ${tripRequest.circuit_title}`,
    `Group: ${pax} travellers${
      tripRequest.luggage_bags > 0 ? ` · ${tripRequest.luggage_bags} bags` : ""
    } · ${tripRequest.duration}`,
    ``,
  ];

  topQuotes.forEach((q, idx) => {
    const perPerson = Math.round(q.total_quote / pax);
    const ratingPart = q.operator_rating > 0 ? ` · ★${q.operator_rating}` : "";
    lines.push(
      `${idx + 1}. *${q.operator_name}* (${q.vehicle_name}, ${q.model_year}${ratingPart})`
    );
    lines.push(
      `   ₹${q.total_quote.toLocaleString("en-IN")} total (₹${perPerson.toLocaleString(
        "en-IN"
      )}/person)`
    );
  });

  if (topQuotes.length === 0) {
    lines.push(`Waiting for verified commercial fleet partners to submit binding quotes.`);
  } else {
    lines.push(``);
    lines.push(`Reply with the option number you prefer so we can lock in the vehicle!`);
  }

  return lines.join("\n");
}

export function openWhatsAppWithText(text: string): void {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}
