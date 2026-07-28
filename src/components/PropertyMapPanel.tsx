"use client";

import dynamic from "next/dynamic";
import type { PropertyMapProps } from "@/components/PropertyMap";

/**
 * Client-only loader for the Leaflet map. Leaflet touches `window` on import,
 * so the map must never be server-rendered — hence dynamic({ ssr: false }),
 * which is only allowed from inside a Client Component.
 */
const PropertyMap = dynamic(
  () => import("@/components/PropertyMap").then((m) => m.PropertyMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[380px] items-center justify-center rounded-xl border border-line bg-surface-2 text-sm text-ink-soft">
        Loading map…
      </div>
    ),
  },
);

export function PropertyMapPanel(props: PropertyMapProps) {
  return <PropertyMap {...props} />;
}
