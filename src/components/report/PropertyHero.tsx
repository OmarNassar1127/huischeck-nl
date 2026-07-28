import { GateBadge, ScoreRing, VerdictChip } from "@/components/badges";
import { ExternalIcon, ImageIcon, XIcon } from "@/components/icons";
import { PhotoCarousel } from "@/components/report/PhotoCarousel";
import type { GateFailure } from "@/components/report/scorecard-data";
import { cx, formatDate } from "@/lib/format";
import type { GateStatus, ListingMeta, Verdict } from "@/lib/types";

const VERDICT_TINT: Record<Verdict, string> = {
  "Strong fit": "border-pass/30 bg-pass-soft/60",
  "Worth a viewing": "border-accent/25 bg-accent-soft/70",
  "Has dealbreakers": "border-fail/30 bg-fail-soft/60",
};

/**
 * The subtle Funda "Populariteit" line under the address: when it was listed,
 * live days-on-market, and the views/saved snapshot. Each piece is dropped when
 * its field is null; days-on-market is computed at render (so it stays current
 * without re-running research) and omitted when the listed date is unknown.
 * Returns [] when there's nothing to show, so the caller can hide the line.
 */
function buildListingMetaParts(meta: ListingMeta): string[] {
  const parts: string[] = [];
  if (meta.listedDate !== null) {
    parts.push(`Listed ${formatDate(meta.listedDate)}`);
    const days = Math.max(
      0,
      Math.floor((Date.now() - new Date(meta.listedDate).getTime()) / 86_400_000),
    );
    parts.push(days === 1 ? "1 day on Funda" : `${days} days on Funda`);
  }
  if (meta.views !== null) parts.push(`${meta.views.toLocaleString("nl-NL")} views`);
  if (meta.saved !== null) parts.push(`${meta.saved.toLocaleString("nl-NL")} saved`);
  return parts;
}

/**
 * The 3-second answer. One photo (the harvested gallery, carouselled), the
 * address, and the headline verdict — score ring, verdict chip, gate badge and
 * the one-line `verdictLine`. The carousel is the only client child; the rest
 * is server-rendered.
 *
 * Photo source order: the validated gallery → the single card image → a
 * placeholder tile when neither is available.
 */
export function PropertyHero({
  address,
  locationLine,
  fundaUrl,
  imagePath,
  gallery,
  listingMeta,
  score,
  verdict,
  gateStatus,
  gateFailures,
  verdictLine,
}: {
  address: string;
  locationLine: string;
  fundaUrl: string | null;
  imagePath: string | null;
  gallery: string[];
  listingMeta: ListingMeta | null;
  score: number | null;
  verdict: Verdict;
  gateStatus: GateStatus;
  gateFailures: GateFailure[];
  verdictLine: string;
}) {
  // Gallery first; fall back to the single card image; else nothing → placeholder.
  const photos = gallery.length > 0 ? gallery : imagePath ? [imagePath] : [];

  // Funda "Populariteit" — only rendered when at least one field is present.
  const metaParts = listingMeta ? buildListingMetaParts(listingMeta) : [];

  return (
    <section className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
      {/* Photo — dominant on desktop, full-width on mobile. */}
      <div className="lg:w-[58%] lg:shrink-0">
        {photos.length > 0 ? (
          <PhotoCarousel images={photos} alt={address} />
        ) : (
          <div className="flex aspect-[16/10] w-full items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface-2 text-ink-faint sm:aspect-[16/9]">
            <ImageIcon className="h-10 w-10" />
          </div>
        )}
      </div>

      {/* The answer block. */}
      <div
        className={cx(
          "flex flex-1 flex-col justify-between gap-4 rounded-[var(--radius-card)] border p-5 sm:p-6",
          VERDICT_TINT[verdict],
        )}
      >
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold leading-tight tracking-tight sm:text-[28px]">
            {address}
          </h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            {locationLine}
            {fundaUrl && (
              <>
                {"  ·  "}
                <a
                  href={fundaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-accent hover:underline"
                >
                  Funda listing
                  <ExternalIcon className="h-3 w-3" />
                </a>
              </>
            )}
          </p>
          {metaParts.length > 0 && (
            <p className="mt-1 text-xs text-ink-soft">
              {metaParts.join("  ·  ")}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-4">
            <ScoreRing score={score} size={84} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <VerdictChip verdict={verdict} />
                <GateBadge status={gateStatus} />
              </div>
              <p className="mt-2 text-[15px] font-semibold leading-snug text-ink">
                {verdictLine}
              </p>
            </div>
          </div>

          {gateStatus === "fail" && gateFailures.length > 0 && (
            <div className="rounded-xl border border-fail/25 bg-fail-soft/40 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-fail">
                Why it failed
              </p>
              <ul className="mt-1.5 flex flex-col gap-1">
                {gateFailures.map((g, i) => (
                  <li
                    key={`${g.label}-${i}`}
                    className="flex items-start gap-1.5 text-[13px] leading-snug"
                  >
                    <XIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fail" />
                    <span className="text-ink">
                      <span className="font-semibold">{g.label}</span>
                      <span className="text-ink-soft"> · {g.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
