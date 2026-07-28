import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// The white house mark, as a standalone SVG drawn onto the teal field below.
const HOUSE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-6 8 6"/><path d="M6 10v9h12v-9"/></svg>`;

/**
 * The iOS home-screen icon (apple-touch-icon). iOS masks the corners itself,
 * so this is a full-bleed teal field with the brand house centred on it.
 * Generated via ImageResponse so it stays in sync with the brand mark.
 */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          alignItems: "center",
          justifyContent: "center",
          background: "#0f766e",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          width={106}
          height={106}
          alt=""
          src={`data:image/svg+xml;base64,${btoa(HOUSE)}`}
        />
      </div>
    ),
    size,
  );
}
