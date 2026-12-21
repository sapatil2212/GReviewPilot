import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT =
  "GReviewPilot — One Platform. Every Business Profile. Complete Control.";

/** Shared Open Graph / Twitter card so the two routes cannot drift. */
export function renderOgCard() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "linear-gradient(135deg, #0B1528 0%, #1E3A8A 55%, #0F766E 100%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ fontSize: 30, opacity: 0.85, letterSpacing: 2 }}>
          GREVIEWPILOT
        </div>
        <div
          style={{
            marginTop: 28,
            fontSize: 68,
            fontWeight: 700,
            lineHeight: 1.08,
            maxWidth: 1000,
          }}
        >
          One Platform. Every Business Profile. Complete Control.
        </div>
        <div style={{ marginTop: 32, fontSize: 28, opacity: 0.85, maxWidth: 950 }}>
          Business profile management, customer feedback, content and performance.
        </div>
        <div
          style={{
            marginTop: 56,
            display: "flex",
            fontSize: 22,
            opacity: 0.75,
          }}
        >
          Independent third-party platform · Not a Google product
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
