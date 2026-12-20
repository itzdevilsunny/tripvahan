import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tripvahan — Group & Circuit Transport Marketplace",
    short_name: "Tripvahan",
    description:
      "Plan outstation trips, compare verified commercial operator quotes, and manage bookings with atomic transparency.",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f6fa",
    theme_color: "#075E54",
  };
}
