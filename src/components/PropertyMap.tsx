"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { cx } from "@/lib/format";
import type { AmenityCategory, AmenityKind } from "@/lib/types";

export interface MapProperty {
  lat: number;
  lng: number;
  address: string;
}

export interface MapRoute {
  id: number;
  name: string;
  lat: number;
  lng: number;
  minutes: number | null;
  color: string;
}

export interface MapAmenity {
  category: AmenityCategory;
  kind: AmenityKind | null;
  name: string;
  lat: number;
  lng: number;
}

export interface PropertyMapProps {
  property: MapProperty;
  routes: MapRoute[];
  amenities: MapAmenity[];
}

interface OsrmResponse {
  routes?: { geometry?: { coordinates?: [number, number][] } }[];
}

// White-stroke glyphs, matching the app's icon set.
const HOUSE_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/></svg>`;
const FLAG_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 4.5h12l-3 4 3 4H6"/></svg>`;
const CART_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2l2.4 11.2A2 2 0 0 0 9.3 17h7.8a2 2 0 0 0 2-1.6L21 8H6"/><circle cx="9.5" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/></svg>`;
const TRAIN_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="12" height="13" rx="2.5"/><path d="M6 11h12M9.5 21l1.5-4M14.5 21L13 17"/></svg>`;
const METRO_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 15.5v-7l3.5 4 3.5-4v7"/></svg>`;
const TRAM_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="5" width="10" height="11" rx="2"/><path d="M7 11h10M12 5V2M9.5 21l1.5-4M14.5 21L13 17"/></svg>`;
const BUS_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="11" rx="2.5"/><path d="M4 10.5h16M8 19v-2.5M16 19v-2.5"/></svg>`;
const SCHOOL_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4 2 9l10 5 10-5-10-5Z"/><path d="M6 11.5V16c0 1.5 2.7 2.7 6 2.7s6-1.2 6-2.7v-4.5"/></svg>`;
const DAYCARE_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="2.6"/><path d="M12 8.6v6.4M8.5 12h7M9 20l3-5 3 5"/></svg>`;

type LayerKey =
  | "supermarket"
  | "school"
  | "daycare"
  | "train"
  | "metro"
  | "tram"
  | "bus"
  | "transit";

const AMENITY_STYLE: Record<
  LayerKey,
  { color: string; glyph: string; label: string }
> = {
  supermarket: { color: "#d97706", glyph: CART_SVG, label: "Supermarket" },
  school: { color: "#7c3aed", glyph: SCHOOL_SVG, label: "School" },
  daycare: { color: "#db2777", glyph: DAYCARE_SVG, label: "Daycare" },
  train: { color: "#1d4ed8", glyph: TRAIN_SVG, label: "Train" },
  metro: { color: "#dc2626", glyph: METRO_SVG, label: "Metro" },
  tram: { color: "#15803d", glyph: TRAM_SVG, label: "Tram" },
  bus: { color: "#475569", glyph: BUS_SVG, label: "Bus" },
  transit: { color: "#64748b", glyph: TRAIN_SVG, label: "Transit stop" },
};

const LAYER_ORDER: LayerKey[] = [
  "supermarket",
  "school",
  "daycare",
  "train",
  "metro",
  "tram",
  "bus",
  "transit",
];

function amenityLayerKey(a: MapAmenity): LayerKey {
  if (a.category === "supermarket") return "supermarket";
  if (a.category === "school") return "school";
  if (a.category === "daycare") return "daycare";
  return a.kind ?? "transit";
}

function circleIcon(color: string, glyph: string, size: number): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 1px 5px rgba(16,48,44,.45);display:flex;align-items:center;justify-content:center">${glyph}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

/** Escape values that go into Leaflet popups (built as raw HTML strings). */
function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );
}

/**
 * Leaflet + OpenStreetMap map for one property: the home, the reference
 * locations with their commute routes, and nearby amenities (supermarkets +
 * train/metro/tram/bus). Routes toggle via the chips; amenity layers toggle
 * via the in-map legend, so the map never gets crowded.
 */
export function PropertyMap({ property, routes, amenities }: PropertyMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeLayersRef = useRef<
    Map<number, { line: L.Polyline; marker: L.Marker }>
  >(new Map());
  const amenityGroupsRef = useRef<Map<LayerKey, L.LayerGroup>>(new Map());

  const presentKinds = LAYER_ORDER.filter((k) =>
    amenities.some((a) => amenityLayerKey(a) === k),
  );

  const [visibleRoutes, setVisibleRoutes] = useState<Set<number>>(
    () => new Set(routes.map((r) => r.id)),
  );
  const [visibleKinds, setVisibleKinds] = useState<Set<LayerKey>>(
    () => new Set(presentKinds),
  );

  // Build the map once.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, { scrollWheelZoom: true }).setView(
      [property.lat, property.lng],
      13,
    );
    mapRef.current = map;
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const bounds = L.latLngBounds([[property.lat, property.lng]]);

    L.marker([property.lat, property.lng], {
      icon: circleIcon("#0b3a35", HOUSE_SVG, 36),
      zIndexOffset: 1000,
    })
      .addTo(map)
      .bindPopup(escapeHtml(property.address));

    for (const r of routes) {
      bounds.extend([r.lat, r.lng]);
      const line = L.polyline(
        [
          [property.lat, property.lng],
          [r.lat, r.lng],
        ],
        { color: r.color, weight: 4, opacity: 0.85 },
      );
      const marker = L.marker([r.lat, r.lng], {
        icon: circleIcon(r.color, FLAG_SVG, 28),
      }).bindPopup(
        escapeHtml(r.minutes !== null ? `${r.name} — ${r.minutes} min` : r.name),
      );
      routeLayersRef.current.set(r.id, { line, marker });
      line.addTo(map);
      marker.addTo(map);
    }

    const groups = new Map<LayerKey, L.LayerGroup>();
    for (const a of amenities) {
      const key = amenityLayerKey(a);
      let group = groups.get(key);
      if (!group) {
        group = L.layerGroup();
        groups.set(key, group);
      }
      const style = AMENITY_STYLE[key];
      L.marker([a.lat, a.lng], {
        icon: circleIcon(style.color, style.glyph, 22),
      })
        .bindPopup(escapeHtml(`${style.label}: ${a.name}`))
        .addTo(group);
      bounds.extend([a.lat, a.lng]);
    }
    for (const group of groups.values()) group.addTo(map);
    amenityGroupsRef.current = groups;

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 15 });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      routeLayersRef.current.clear();
      amenityGroupsRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Replace the straight placeholder lines with real driving routes (OSRM —
  // free + keyless). On any failure the straight line stays as the fallback.
  useEffect(() => {
    let cancelled = false;
    for (const r of routes) {
      const entry = routeLayersRef.current.get(r.id);
      if (!entry) continue;
      const url = `https://router.project-osrm.org/route/v1/driving/${property.lng},${property.lat};${r.lng},${r.lat}?overview=full&geometries=geojson`;
      fetch(url)
        .then((res) => (res.ok ? (res.json() as Promise<OsrmResponse>) : null))
        .then((data) => {
          if (cancelled || !data) return;
          const coords = data.routes?.[0]?.geometry?.coordinates;
          if (Array.isArray(coords) && coords.length > 1) {
            entry.line.setLatLngs(coords.map((c) => [c[1], c[0]]));
          }
        })
        .catch(() => {
          // Keep the straight-line fallback.
        });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync route visibility with the toggle chips.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const [id, { line, marker }] of routeLayersRef.current) {
      const on = visibleRoutes.has(id);
      for (const layer of [line, marker]) {
        if (on && !map.hasLayer(layer)) layer.addTo(map);
        else if (!on && map.hasLayer(layer)) map.removeLayer(layer);
      }
    }
  }, [visibleRoutes]);

  // Sync amenity layers with the legend.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const [key, group] of amenityGroupsRef.current) {
      const on = visibleKinds.has(key);
      if (on && !map.hasLayer(group)) group.addTo(map);
      else if (!on && map.hasLayer(group)) map.removeLayer(group);
    }
  }, [visibleKinds]);

  function toggleRoute(id: number) {
    setVisibleRoutes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleKind(key: LayerKey) {
    setVisibleKinds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-2.5">
      {routes.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {routes.map((r) => (
            <Chip
              key={r.id}
              on={visibleRoutes.has(r.id)}
              color={r.color}
              onClick={() => toggleRoute(r.id)}
            >
              {r.name}
              {r.minutes !== null && (
                <span className="tnum opacity-70"> · {r.minutes}m</span>
              )}
            </Chip>
          ))}
        </div>
      )}

      <div className="relative isolate h-[380px] w-full overflow-hidden rounded-xl border border-line">
        <div ref={containerRef} className="absolute inset-0" />
        {presentKinds.length > 0 && (
          <div className="absolute bottom-2 left-2 z-[1100] flex flex-col gap-0.5 rounded-lg border border-line bg-surface/95 p-1.5 shadow-[0_6px_20px_-8px_rgba(16,48,44,.5)] backdrop-blur">
            {presentKinds.map((key) => {
              const style = AMENITY_STYLE[key];
              const on = visibleKinds.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleKind(key)}
                  aria-pressed={on}
                  className={cx(
                    "flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-1 text-left text-[11px] font-medium transition-colors hover:bg-surface-2",
                    on ? "text-ink" : "text-ink-faint",
                  )}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{
                      backgroundColor: on ? style.color : "transparent",
                      border: `1.5px solid ${style.color}`,
                    }}
                  />
                  {style.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function Chip({
  on,
  color,
  onClick,
  children,
}: {
  on: boolean;
  color: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        "inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors",
        on
          ? "border-line-strong bg-surface text-ink"
          : "border-line bg-surface-2 text-ink-faint",
      )}
    >
      <span
        className="h-2.5 w-2.5 shrink-0 rounded-full"
        style={{
          backgroundColor: on ? color : "transparent",
          border: `1.5px solid ${color}`,
        }}
      />
      {children}
    </button>
  );
}
