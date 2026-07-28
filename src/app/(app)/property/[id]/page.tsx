import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, ExternalIcon } from "@/components/icons";
import { FunnelControls } from "@/components/FunnelControls";
import { ViewingChecklist } from "@/components/ViewingChecklist";
import { PropertyActions } from "@/components/PropertyActions";
import { ReportView } from "@/components/report/ReportView";
import { ResearchProgress } from "@/components/ResearchProgress";
import { Banner } from "@/components/ui";
import { getPropertyDetail } from "@/db/property-repo";
import { getReferenceLocations } from "@/db/settings-repo";
import { parseId } from "@/lib/api";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function PropertyPage({ params }: Props) {
  const pid = parseId((await params).id);
  if (pid === null) notFound();

  const detail = getPropertyDetail(pid);
  if (!detail) notFound();
  const referenceLocations = getReferenceLocations();

  const locationLine =
    [detail.postcode, detail.city].filter(Boolean).join("  ") || "Location";

  return (
    <div>
      {/* Page chrome — its own short cascade. The report below is a separate
          sibling cascade (see globals.css → .enter-cascade), so nothing
          animates inside a still-moving ancestor.

          For a completed report the title + photo live in PropertyHero, so the
          chrome is just the back-link + actions. The researching/error states
          keep a lightweight title here so the page still says which property
          it is. */}
      <div className="mb-5 enter-cascade">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[36px] items-center gap-1.5 text-sm text-ink-soft transition-colors hover:text-ink"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            All properties
          </Link>
          {detail.status !== "researching" && (
            <PropertyActions propertyId={pid} status={detail.status} />
          )}
        </div>

        {detail.status !== "complete" && (
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
              {detail.address}
            </h1>
            <p className="mt-1 text-sm text-ink-soft">
              {locationLine}
              {detail.fundaUrl && (
                <>
                  {"  ·  "}
                  <a
                    href={detail.fundaUrl}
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
          </div>
        )}
      </div>

      {detail.status === "researching" && (
        <div className="hc-enter">
          <ResearchProgress
            propertyId={pid}
            initialStep={detail.progressStep}
            updatedAt={detail.updatedAt}
          />
        </div>
      )}

      {detail.status === "error" && (
        <div className="hc-enter flex flex-col gap-3">
          <Banner tone="error">
            Research failed: {detail.errorMessage ?? "unknown error"}
          </Banner>
          <p className="text-sm leading-relaxed text-ink-soft">
            The parsed facts have been kept. Use “Re-run research” above to try
            again — this was a failed run, not a verdict on the property.
          </p>
        </div>
      )}

      {detail.status === "complete" && (
        <ReportView detail={detail} referenceLocations={referenceLocations} />
      )}

      {detail.status === "complete" && detail.report && (
        <div className="mt-4 hc-enter">
          <ViewingChecklist report={detail.report} />
        </div>
      )}

      <div className="mt-4 hc-enter">
        <FunnelControls
          propertyId={pid}
          status={detail.funnelStatus}
          bidAmount={detail.bidAmount}
          notes={detail.notes}
        />
      </div>
    </div>
  );
}
