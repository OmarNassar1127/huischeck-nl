"use client";

import {
  AlertIcon,
  BoltIcon,
  CarIcon,
  EuroIcon,
  MapPinIcon,
  ScrollIcon,
} from "@/components/icons";
import { cx } from "@/lib/format";
import type {
  ScorecardTile,
  SectionId,
  TileIconKey,
  TileTone,
} from "@/components/report/scorecard-data";

/** Tone → tile surface. Mirrors the badge tints already in the system. */
const TONE_CLS: Record<TileTone, string> = {
  pass: "border-pass/25 bg-pass-soft/70 text-pass",
  warn: "border-warn/25 bg-warn-soft/80 text-warn",
  fail: "border-fail/25 bg-fail-soft/70 text-fail",
  neutral: "border-line bg-surface-2 text-ink-soft",
};

/** Key → icon component. Tiles carry a string key (serializable across the
 *  server→client boundary); the component is resolved here, client-side. */
const TILE_ICONS: Record<TileIconKey, typeof EuroIcon> = {
  euro: EuroIcon,
  car: CarIcon,
  scroll: ScrollIcon,
  bolt: BoltIcon,
  map: MapPinIcon,
  alert: AlertIcon,
};

/**
 * At-a-glance tile grid. 2-col on mobile, up to 6 across on desktop. Each tile
 * is a button that opens + scrolls to its accordion section via `onOpen`.
 */
export function Scorecard({
  tiles,
  onOpen,
}: {
  tiles: ScorecardTile[];
  onOpen: (sectionId: SectionId) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      {tiles.map((tile) => {
        const Icon = TILE_ICONS[tile.icon];
        return (
          <button
            key={tile.key}
            type="button"
            onClick={() => onOpen(tile.sectionId)}
            className={cx(
              "flex flex-col gap-2 rounded-[var(--radius-card)] border p-3.5 text-left shadow-sm transition-all duration-200",
              "hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
              TONE_CLS[tile.tone],
            )}
          >
            <span className="flex items-center gap-1.5">
              <Icon className="h-4 w-4 shrink-0" />
              <span className="text-[11px] font-medium uppercase tracking-wide opacity-90">
                {tile.label}
              </span>
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="tnum text-[15px] font-semibold leading-tight text-ink">
                {tile.value}
              </span>
              {tile.hint && (
                <span className="text-[10px] font-medium leading-tight text-ink-faint">
                  {tile.hint}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
