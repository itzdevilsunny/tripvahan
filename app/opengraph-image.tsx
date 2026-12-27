import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Tripvahan — Verified Yellow-Plate Group Travel & Cab Marketplace";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #073B35 0%, #075E54 55%, #0B2220 100%)",
          color: "#FFFFFF",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "18px",
              background: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#075E54",
              fontSize: "34px",
              fontWeight: 800,
            }}
          >
            T
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: "38px", fontWeight: 800, letterSpacing: "-0.02em" }}>
              Tripvahan
            </div>
            <div style={{ fontSize: "18px", color: "#A7F3D0", letterSpacing: "0.08em" }}>
              VERIFIED COMMERCIAL YELLOW-PLATE FLEETS
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div
            style={{
              fontSize: "58px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
            }}
          >
            Compare binding quotes from verified fleet partners.
          </div>
          <div style={{ fontSize: "26px", color: "#D1FAE5", lineHeight: 1.35 }}>
            Outstation group travel across India · Zero surge pricing · OTP trip sheets · 20% advance lock
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255,255,255,0.22)",
            paddingTop: "24px",
            fontSize: "22px",
            color: "#ECFDF5",
          }}
        >
          <span>tripvahan.vercel.app</span>
          <span>Sedans · SUVs · Tempo Travellers · Coaches</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
