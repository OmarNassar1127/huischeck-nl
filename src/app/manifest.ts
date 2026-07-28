import type { MetadataRoute } from "next";

/**
 * Web app manifest — lets huischeck install as a standalone app from the
 * browser ("Add to Home Screen"), with the right name, icon and colours.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "huischeck — property due-diligence",
    short_name: "huischeck",
    description:
      "Per-property due-diligence for buying a house in the Netherlands.",
    start_url: "/",
    display: "standalone",
    background_color: "#eef2f1",
    theme_color: "#0f766e",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
