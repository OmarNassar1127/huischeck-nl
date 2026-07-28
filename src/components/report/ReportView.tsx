import {
  BuildingIcon,
  CartIcon,
  EuroIcon,
  ExternalIcon,
  MapPinIcon,
  ScrollIcon,
  TransitIcon,
} from "@/components/icons";
import { PropertyMapPanel } from "@/components/PropertyMapPanel";
import { CommuteTable } from "@/components/report/CommuteTable";
import { ConditionPanel } from "@/components/report/ConditionPanel";
import { ErfpachtPanel } from "@/components/report/ErfpachtPanel";
import { FinancePanel } from "@/components/report/FinancePanel";
import { PropertyHero } from "@/components/report/PropertyHero";
import {
  ReportBody,
  type ReportSection,
} from "@/components/report/ReportBody";
import {
  buildGateFailures,
  buildScorecardTiles,
} from "@/components/report/scorecard-data";
import { ScoreBreakdownPanel } from "@/components/report/ScoreBreakdownPanel";
import { Banner } from "@/components/ui";
import { formatDate, formatDistance } from "@/lib/format";
import type {
  AmenityResult,
  PropertyDetail,
  ReferenceLocation,
} from "@/lib/types";

/** Distinct route/marker colours, one per reference location (cycled). */
const ROUTE_COLORS = ["#0d9488", "#2563eb", "#7c3aed", "#db2777"];

function AmenityList({ items }: { items: AmenityResult[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((a, i) => (
        <li
          key={`${a.category}-${i}`}
          className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 px-3 py-2.5"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            {a.category === "supermarket" ? (
              <CartIcon className="h-4 w-4" />
            ) : (
              <TransitIcon className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{a.name}</p>
            <p className="tnum text-xs text-ink-soft">
              {[
                a.walkMinutes !== null ? `${a.walkMinutes} min walk` : null,
                a.bikeMinutes !== null ? `${a.bikeMinutes} min bike` : null,
                a.distanceMeters !== null
                  ? formatDistance(a.distanceMeters)
                  : null,
              ]
                .filter(Boolean)
                .join(" · ") || "Distance unknown"}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-soft">
      {children}
    </span>
  );
}

export function ReportView({
  detail,
  referenceLocations,
}: {
  detail: PropertyDetail;
  referenceLocations: ReferenceLocation[];
}) {
  const report = detail.report;
  if (!report) {
    return (
      <Banner tone="warn">
        This property has no report yet. Re-run the research to generate one.
      </Banner>
    );
  }
  const n = report.neighbourhood;

  // Shape the map inputs — only points that actually have coordinates.
  const mapProperty =
    detail.lat !== null && detail.lng !== null
      ? { lat: detail.lat, lng: detail.lng, address: detail.address }
      : null;
  const commuteByLoc = new Map(
    detail.commutes.map((c) => [c.referenceLocationId, c] as const),
  );
  const mapRoutes = referenceLocations.flatMap((loc, i) =>
    loc.lat !== null && loc.lng !== null
      ? [
          {
            id: loc.id,
            name: loc.name,
            lat: loc.lat,
            lng: loc.lng,
            minutes: commuteByLoc.get(loc.id)?.onPeak.minutes ?? null,
            color: ROUTE_COLORS[i % ROUTE_COLORS.length] ?? "#0d9488",
          },
        ]
      : [],
  );
  const mapAmenities = detail.amenities.flatMap((a) =>
    a.lat !== null && a.lng !== null
      ? [
          {
            category: a.category,
            kind: a.kind,
            name: a.name,
            lat: a.lat,
            lng: a.lng,
          },
        ]
      : [],
  );
  // The amenity-list card stays focused on the scored amenities; schools and
  // daycare are an informational map layer only.
  const listedAmenities = detail.amenities.filter(
    (a) => a.category === "supermarket" || a.category === "transit_station",
  );

  const locationLine =
    [detail.postcode, detail.city].filter(Boolean).join("  ") || "Location";

  const tiles = buildScorecardTiles(detail);

  // ── Accordion sections — each wraps the EXISTING panel unchanged. ───────────
  const sections: ReportSection[] = [];

  if (report.finance) {
    sections.push({
      id: "money",
      title: "Money & affordability",
      icon: <EuroIcon className="h-4 w-4" />,
      summary: "Max mortgage, budget fit and the gemeente starterslening.",
      defaultOpen: true,
      body: <FinancePanel finance={report.finance} />,
    });
  }

  if (report.condition) {
    sections.push({
      id: "condition",
      title: "Condition & renovation",
      icon: <BuildingIcon className="h-4 w-4" />,
      summary: "Renovation read, what you can keep, red flags to check.",
      body: (
        <ConditionPanel
          condition={report.condition}
          price={detail.price}
          totalBudget={report.finance?.assessment?.fit?.totalBudget ?? null}
          energyFinanceable={
            report.finance?.assessment?.energyMeasures?.financeable ?? null
          }
        />
      ),
    });
  }

  sections.push({
    id: "commute",
    title: "Commute & location",
    icon: <MapPinIcon className="h-4 w-4" />,
    summary: "Rush-hour drives to your reference locations, on the map.",
    body: (
      <div className="flex flex-col gap-4">
        {mapProperty && (
          <PropertyMapPanel
            property={mapProperty}
            routes={mapRoutes}
            amenities={mapAmenities}
          />
        )}
        {report.sections.commute && (
          <p className="text-sm leading-relaxed text-ink-soft">
            {report.sections.commute}
          </p>
        )}
        <CommuteTable commutes={detail.commutes} />
      </div>
    ),
  });

  sections.push({
    id: "neighbourhood",
    title: "Neighbourhood & safety",
    icon: <MapPinIcon className="h-4 w-4" />,
    summary:
      n.available && n.safetyRating !== null
        ? `Safety ${n.safetyRating}/5${n.buurt ? ` · ${n.buurt}` : ""}`
        : "Safety and livability research for the area.",
    body: n.available ? (
      <div className="flex flex-col gap-3">
        {(n.buurt ||
          n.safetyRating !== null ||
          n.livabilityRating !== null) && (
          <div className="flex flex-wrap gap-2">
            {n.buurt && <Pill>{n.buurt}</Pill>}
            {n.safetyRating !== null && <Pill>Safety {n.safetyRating}/5</Pill>}
            {n.livabilityRating !== null && (
              <Pill>Livability {n.livabilityRating}/5</Pill>
            )}
          </div>
        )}
        {report.sections.neighbourhood && (
          <p className="text-sm leading-relaxed text-ink-soft">
            {report.sections.neighbourhood}
          </p>
        )}
        {n.safetyNote && (
          <p className="text-sm leading-relaxed text-ink">{n.safetyNote}</p>
        )}
        {n.profile && (
          <p className="text-sm leading-relaxed text-ink-soft">{n.profile}</p>
        )}
      </div>
    ) : (
      <Banner tone="warn">
        Neighbourhood research could not be completed:{" "}
        {n.error ?? "unknown error"}. This is a failed lookup, not a finding —
        re-run the research to retry it.
      </Banner>
    ),
  });

  sections.push({
    id: "erfpacht",
    title: "Erfpacht (leasehold)",
    icon: <ScrollIcon className="h-4 w-4" />,
    summary: report.erfpacht.verdict,
    body: (
      <>
        <ErfpachtPanel erfpacht={report.erfpacht} />
        {report.sections.erfpacht && (
          <p className="mt-3 border-t border-line pt-3 text-sm leading-relaxed text-ink-soft">
            {report.sections.erfpacht}
          </p>
        )}
      </>
    ),
  });

  sections.push({
    id: "amenities",
    title: "Nearby amenities",
    icon: <CartIcon className="h-4 w-4" />,
    summary: "Nearest supermarket and transit, on foot and by bike.",
    body: (
      <>
        {report.sections.amenities && (
          <p className="mb-3 text-sm leading-relaxed text-ink-soft">
            {report.sections.amenities}
          </p>
        )}
        {listedAmenities.length > 0 ? (
          <AmenityList items={listedAmenities} />
        ) : (
          <p className="text-sm leading-relaxed text-ink-soft">
            No supermarket or station was found nearby, or the lookup did not
            complete.
          </p>
        )}
      </>
    ),
  });

  sections.push({
    id: "score",
    title: "Score breakdown",
    summary: `Overall ${report.scoreBreakdown.overall}/100 — how the six factors weigh in.`,
    body: (
      <>
        <ScoreBreakdownPanel breakdown={report.scoreBreakdown} />
        {report.sections.score && (
          <p className="mt-3 border-t border-line pt-3 text-sm leading-relaxed text-ink-soft">
            {report.sections.score}
          </p>
        )}
      </>
    ),
  });

  if (report.sources.length > 0) {
    sections.push({
      id: "sources",
      title: "Sources",
      summary: `${report.sources.length} source${report.sources.length === 1 ? "" : "s"} the research cited.`,
      body: (
        <ul className="flex flex-col gap-1.5">
          {report.sources.map((s) => {
            // Never trust a research-provided URL — only http(s) becomes a link.
            const safe = /^https?:\/\//i.test(s.uri);
            return (
              <li key={s.uri}>
                {safe ? (
                  <a
                    href={s.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-start gap-1.5 text-sm text-accent hover:underline"
                  >
                    <ExternalIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="break-words">{s.title}</span>
                  </a>
                ) : (
                  <span className="inline-flex items-start gap-1.5 text-sm text-ink-soft">
                    <ExternalIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="break-words">{s.title}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ),
    });
  }

  return (
    // One entrance cascade for the whole report, starting just after the page
    // chrome's cascade so the page reads as a single wave.
    <div
      className="flex flex-col gap-4 enter-cascade"
      style={{ "--enter-from": "120ms" } as React.CSSProperties}
    >
      <PropertyHero
        address={detail.address}
        locationLine={locationLine}
        fundaUrl={detail.fundaUrl}
        imagePath={detail.imagePath}
        gallery={report.gallery ?? []}
        listingMeta={report.listingMeta ?? null}
        score={report.scoreBreakdown.overall}
        verdict={report.verdict}
        gateStatus={detail.gateStatus}
        gateFailures={buildGateFailures(detail)}
        verdictLine={report.verdictLine}
      />

      <ReportBody
        tiles={tiles}
        sections={sections}
        bottomLine={report.bottomLine}
      />

      <p className="text-center text-xs text-ink-faint">
        Report generated {formatDate(report.generatedAt)}.
      </p>
    </div>
  );
}
