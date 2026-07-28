// The on-demand, per-property research pipeline. No cron, no schedulers — this
// runs once when a property is added or re-run, via Next's after(), so it
// keeps running server-side even if the user leaves the page.

import {
  failResearch,
  finishReport,
  getPropertyById,
  replaceAmenities,
  replaceCommutes,
  updateErfpacht,
  updateGeocode,
  updateProgress,
  updateScoring,
} from "@/db/property-repo";
import { getAppSettings, getReferenceLocations } from "@/db/settings-repo";
import { describeError } from "@/lib/errors";
import { notifyReportFailed, notifyReportReady } from "@/lib/notify";
import { assessCondition } from "@/lib/gemini/condition";
import { resolveListingImages } from "@/lib/funda/listing-images";
import { resolveListingMeta } from "@/lib/funda/listing-meta";
import type { ListingImage } from "@/lib/funda/og-image";
import { researchNeighbourhood } from "@/lib/gemini/neighbourhood";
import {
  writeReport,
  type ReportInput,
  type ReportNarrative,
} from "@/lib/gemini/report";
import { checkStarterslening } from "@/lib/gemini/starterslening";
import { geocodeAddress } from "@/lib/maps/geocode";
import { findAmenities } from "@/lib/maps/places";
import { computeCommutes, type CommuteTarget } from "@/lib/maps/routes";
import { assessErfpacht } from "@/lib/research/erfpacht";
import { assessFinance } from "@/lib/research/finance";
import { scoreProperty } from "@/lib/research/scoring";
import type {
  AppSettings,
  ConditionAssessment,
  ErfpachtAssessment,
  FinanceBlock,
  NeighbourhoodResearch,
  PropertyRecord,
  PropertyReport,
  SourceRef,
} from "@/lib/types";

function fmtEur(n: number): string {
  return `€${Math.round(n).toLocaleString("nl-NL")}`;
}

/**
 * The finance task: deterministic affordability maths plus the gemeente
 * starterslening lookup. With no income set in Settings it resolves to a
 * "not configured" block WITHOUT calling Gemini. Non-fatal like amenities.
 */
async function buildFinanceBlock(
  property: PropertyRecord,
  settings: AppSettings,
): Promise<FinanceBlock> {
  if (settings.financeIncome1 === null && settings.financeIncome2 === null) {
    return { configured: false, assessment: null, starterslening: null, error: null };
  }

  // Deterministic and instant — incomes and birthdates never leave this call.
  const assessment = assessFinance({
    income1: settings.financeIncome1,
    income2: settings.financeIncome2,
    birthdate1: settings.financeBirthdate1,
    birthdate2: settings.financeBirthdate2,
    savings: settings.financeSavings,
    interestRatePct: settings.financeInterestRate,
    price: property.price,
    energyLabel: property.energyLabel,
  });

  // The Gemini lookup gets only the municipality and the asking price.
  const city = property.city?.trim();
  const starterslening = city
    ? await checkStarterslening({
        city,
        price: property.price,
        residence1: settings.financeResidence1,
        residence2: settings.financeResidence2,
      })
    : {
        available: "unknown" as const,
        maxPurchasePrice: null,
        maxLoan: null,
        conditionsSummary: null,
        priceFitsConditions: null,
        youLikelyQualify: "unknown" as const,
        qualifyReason: null,
        sources: [],
        error:
          "The listing has no usable city, so the gemeente could not be determined.",
      };

  return { configured: true, assessment, starterslening, error: null };
}

/**
 * The condition task: harvest the listing gallery photos (reusing the
 * whitelisted preview fetch) and run the multimodal condition read over the
 * already-parsed facts. Informational only — never feeds the score. Non-fatal
 * like amenities/finance: any failure surfaces as { available:false } so the
 * property still completes and the panel shows the failed state.
 *
 * Returns the resolved gallery alongside the assessment so the report can
 * persist the validated URLs for the hero carousel (one resolve, two uses).
 */
async function buildConditionBlock(
  property: PropertyRecord,
): Promise<{ condition: ConditionAssessment; images: ListingImage[] }> {
  const images = await resolveListingImages(property.fundaUrl);
  const condition = await assessCondition({
    listingText: property.listingText?.trim() || null,
    buildYear: property.buildYear,
    energyLabel: property.energyLabel,
    livingM2: property.livingAreaM2,
    price: property.price,
    images,
  });
  return { condition, images };
}

function collectSources(
  erfpacht: ErfpachtAssessment,
  neighbourhood: NeighbourhoodResearch,
): SourceRef[] {
  const seen = new Set<string>();
  const out: SourceRef[] = [];
  for (const s of [...erfpacht.sources, ...neighbourhood.sources]) {
    if (s.uri && !seen.has(s.uri)) {
      seen.add(s.uri);
      out.push(s);
    }
  }
  return out;
}

/** Deterministic report text, used only when the LLM report writer fails. */
function fallbackNarrative(
  input: ReportInput,
  reportError: string,
  amenitiesError: string | null,
): ReportNarrative {
  const failed = input.commutes.filter((c) => c.gatePass === false);
  const gateSummary =
    input.gateStatus === "fail"
      ? `Hard gate FAILED for: ${failed
          .map((c) => c.destinationName)
          .join(", ")} — over the commute limit.`
      : input.gateStatus === "pass"
        ? "All commute gates pass."
        : "Commute gates could not be fully determined.";

  const f = input.facts;
  const factParts = [
    f.propertyType ?? "Property",
    f.price !== null ? `asking ${fmtEur(f.price)}` : "asking price unknown",
    f.livingAreaM2 !== null ? `${f.livingAreaM2} m²` : null,
    f.bedrooms !== null ? `${f.bedrooms} bedroom(s)` : null,
    f.energyLabel ? `energy label ${f.energyLabel}` : "energy label unknown",
    f.buildYear !== null ? `built ${f.buildYear}` : null,
  ].filter((x): x is string => x !== null);

  const commuteText =
    input.commutes
      .map((c) => {
        const on = c.onPeak.minutes;
        const off = c.offPeak.minutes;
        const verdict =
          c.gatePass === true ? "PASS" : c.gatePass === false ? "FAIL" : "n/a";
        return `${c.destinationName}: ${
          on !== null ? `${on} min rush hour` : "rush hour unknown"
        }${off !== null ? `, ${off} min off-peak` : ""} (limit ${
          c.maxMinutes
        }) — ${verdict}`;
      })
      .join("; ") || "No commute data.";

  const amenityText = amenitiesError
    ? `Amenity lookup failed: ${amenitiesError}.`
    : input.amenities.length > 0
      ? input.amenities
          .map(
            (a) =>
              `${a.name} (${a.category}) — ${
                a.walkMinutes !== null
                  ? `${a.walkMinutes} min walk`
                  : "distance unknown"
              }`,
          )
          .join("; ")
      : "No nearby amenities were found.";

  return {
    verdictLine: `${input.verdict} — overall score ${input.score.overall}/100.`,
    gateSummary,
    sections: {
      facts: `${factParts.join(", ")} at ${f.address}.`,
      commute: commuteText,
      erfpacht: input.erfpacht.verdict,
      neighbourhood: input.neighbourhood.available
        ? input.neighbourhood.summary ||
          "Neighbourhood research returned no summary."
        : `Neighbourhood research was unavailable: ${
            input.neighbourhood.error ?? "unknown error"
          }.`,
      amenities: amenityText,
      score: input.score.components
        .map((c) => `${c.label}: ${c.score}/100`)
        .join("; "),
    },
    bottomLine: `Automated summary only — the written report could not be generated (${reportError}). Re-run the research to retry it.`,
  };
}

/**
 * Run the research pipeline for one property. Geocode first, then commute,
 * erfpacht, neighbourhood and amenities run concurrently, then scoring and the
 * report. progress_step is updated as each phase starts so the UI can poll it.
 */
export async function runResearch(propertyId: number): Promise<void> {
  try {
    const property = getPropertyById(propertyId);
    if (!property) return;

    // 1. Geocode — foundational; fatal if it fails. Use the FULL address:
    //    a street + number alone is ambiguous (many Dutch towns share street
    //    names), so the postcode + city are what pin it to the right place.
    updateProgress(propertyId, "geocode");
    const fullAddress =
      [property.address, property.postcode, property.city]
        .map((s) => s?.trim())
        .filter((s): s is string => Boolean(s))
        .join(", ") || property.address;
    let geo;
    try {
      geo = await geocodeAddress(fullAddress);
    } catch (err) {
      const reason = `Address lookup failed (Places API): ${describeError(err)}. Re-run to retry.`;
      failResearch(propertyId, reason);
      await notifyReportFailed(property, reason);
      return;
    }
    if (!geo) {
      const reason = `Could not resolve "${fullAddress}" to a location. Check the address and re-run.`;
      failResearch(propertyId, reason);
      await notifyReportFailed(property, reason);
      return;
    }
    updateGeocode(propertyId, geo.point.lat, geo.point.lng);

    // 2. Research — commute, erfpacht, neighbourhood and amenities, in parallel.
    updateProgress(propertyId, "research");
    const settings = getAppSettings();

    const targets: CommuteTarget[] = [];
    for (const l of getReferenceLocations()) {
      if (l.lat === null || l.lng === null) continue;
      targets.push({
        referenceLocationId: l.id,
        name: l.name,
        address: l.address,
        point: { lat: l.lat, lng: l.lng },
        maxMinutes: l.maxMinutes,
      });
    }
    if (targets.length === 0) {
      const reason =
        "No reference locations have a resolved address yet. Set them on the Settings page, then re-run.";
      failResearch(propertyId, reason);
      await notifyReportFailed(property, reason);
      return;
    }

    const [
      commuteOutcome,
      erfpacht,
      neighbourhood,
      amenitiesOutcome,
      financeOutcome,
      conditionOutcome,
      listingMeta,
    ] = await Promise.all([
      computeCommutes(geo.point, targets).then(
        (commutes) => ({ ok: true as const, commutes }),
        (err: unknown) => ({ ok: false as const, error: describeError(err) }),
      ),
      assessErfpacht({
        ownershipType: property.ownershipType,
        parse: {
          status: property.erfpachtStatus,
          endDate: property.erfpachtEndDate,
          annualCanon: property.erfpachtAnnualCanon,
          rawText: property.erfpachtRawText,
        },
        address: property.address,
        city: property.city,
        warnYears: settings.erfpachtWarnYears,
      }),
      researchNeighbourhood({
        address: property.address,
        postcode: property.postcode,
        city: property.city,
        householdContext: settings.householdContext,
      }),
      findAmenities(geo.point).then(
        (amenities) => ({ ok: true as const, amenities }),
        (err: unknown) => ({ ok: false as const, error: describeError(err) }),
      ),
      buildFinanceBlock(property, settings).then(
        (finance) => ({ ok: true as const, finance }),
        (err: unknown) => ({ ok: false as const, error: describeError(err) }),
      ),
      buildConditionBlock(property).then(
        (condition) => ({ ok: true as const, condition }),
        (err: unknown) => ({ ok: false as const, error: describeError(err) }),
      ),
      // Funda "Populariteit" (listed date + views + saved). Informational only,
      // never scored — one extra preview fetch in parallel. resolveListingMeta
      // never throws, so no ok/err wrapper: it degrades to an all-null block.
      resolveListingMeta(property.fundaUrl),
    ]);

    // Commute is the core gate — fatal if the Routes API failed.
    if (!commuteOutcome.ok) {
      const reason = `Commute lookup failed (Routes API): ${commuteOutcome.error}. Re-run to retry.`;
      failResearch(propertyId, reason);
      await notifyReportFailed(property, reason);
      return;
    }
    const commutes = commuteOutcome.commutes;
    replaceCommutes(propertyId, commutes);

    updateErfpacht(propertyId, {
      ownershipType: erfpacht.ownershipType,
      erfpachtStatus: erfpacht.status,
      erfpachtEndDate: erfpacht.endDate,
      erfpachtAnnualCanon: erfpacht.annualCanon,
      erfpachtRawText: property.erfpachtRawText,
    });

    const amenities = amenitiesOutcome.ok ? amenitiesOutcome.amenities : [];
    const amenitiesError = amenitiesOutcome.ok ? null : amenitiesOutcome.error;
    replaceAmenities(propertyId, amenities);

    // Finance is non-fatal: on a task failure the property still completes
    // and the panel shows what failed.
    const finance: FinanceBlock = financeOutcome.ok
      ? financeOutcome.finance
      : {
          configured: true,
          assessment: null,
          starterslening: null,
          error: financeOutcome.error,
        };

    // Condition is non-fatal too: a task failure stores an { available:false }
    // assessment carrying the error, so the panel renders the failed state.
    const condition: ConditionAssessment = conditionOutcome.ok
      ? conditionOutcome.condition.condition
      : {
          available: false,
          keepList: [],
          renovation: null,
          redFlags: [],
          photosConsidered: 0,
          error: conditionOutcome.error,
        };

    // Validated gallery photo URLs for the hero carousel — only the ones that
    // actually load (resolveListingImages already verified each). Empty when
    // the condition task failed or no gallery was found; the hero then falls
    // back to the single card image.
    const gallery: string[] = conditionOutcome.ok
      ? conditionOutcome.condition.images
          .map((img) => img.url)
          .filter((url): url is string => url !== null)
      : [];

    // 3. Scoring — pure deterministic code.
    updateProgress(propertyId, "scoring");
    const { gateStatus, breakdown, verdict } = scoreProperty({
      energyLabel: property.energyLabel,
      price: property.price,
      commutes,
      erfpacht,
      neighbourhood,
      amenities,
      weights: settings.weights,
      budgetMax: settings.budgetMax,
    });
    updateScoring(propertyId, breakdown.overall, gateStatus, verdict);

    // 4. Report — LLM narrative, with a deterministic fallback.
    updateProgress(propertyId, "report");
    const reportInput: ReportInput = {
      verdict,
      gateStatus,
      facts: {
        address: property.address,
        price: property.price,
        livingAreaM2: property.livingAreaM2,
        bedrooms: property.bedrooms,
        propertyType: property.propertyType,
        energyLabel: property.energyLabel,
        buildYear: property.buildYear,
      },
      commutes,
      erfpacht,
      neighbourhood,
      amenities,
      score: breakdown,
      // The makelaar's full paraphrased description — lets the writer cover
      // layout / renovations / garden / VvE, not just the structured numbers.
      listingText: property.listingText.trim() || null,
      // Deterministic affordability facts the writer may mention but must not
      // alter. Omitted entirely when finance isn't configured in Settings.
      finance: finance.configured ? finance : null,
      // The condition read — the writer may mention it, but the renovation €
      // and any figure are facts to quote, never recompute; red flags are
      // unverified. Omitted entirely unless the read succeeded.
      condition: condition.available ? condition : null,
    };
    let narrative: ReportNarrative;
    try {
      narrative = await writeReport(reportInput);
    } catch (err) {
      narrative = fallbackNarrative(
        reportInput,
        describeError(err),
        amenitiesError,
      );
    }

    const report: PropertyReport = {
      verdict,
      verdictLine: narrative.verdictLine,
      gateSummary: narrative.gateSummary,
      sections: narrative.sections,
      bottomLine: narrative.bottomLine,
      scoreBreakdown: breakdown,
      erfpacht,
      neighbourhood,
      finance,
      condition,
      gallery,
      listingMeta,
      sources: collectSources(erfpacht, neighbourhood),
      generatedAt: new Date().toISOString(),
    };
    finishReport(propertyId, report);
    // Best-effort push — no-op unless Telegram creds are configured.
    await notifyReportReady(property, verdict, breakdown.overall);
  } catch (err) {
    const reason = describeError(err);
    failResearch(propertyId, reason);
    const failed = getPropertyById(propertyId);
    if (failed) await notifyReportFailed(failed, reason);
  }
}
