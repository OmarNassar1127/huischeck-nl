"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/form";
import { HomeIcon, PlusIcon } from "@/components/icons";
import { PropertyCard } from "@/components/PropertyCard";
import { FUNNEL_LABELS } from "@/components/FunnelBadge";
import { EmptyState, PageHeader } from "@/components/ui";
import { cx } from "@/lib/format";
import {
  FUNNEL_STATUSES,
  type FunnelStatus,
  type PropertySummary,
} from "@/lib/types";

type SortKey = "score" | "recent";

export function Dashboard({ initial }: { initial: PropertySummary[] }) {
  const [properties, setProperties] = useState<PropertySummary[]>(initial);
  const [sort, setSort] = useState<SortKey>("score");
  const [funnelFilter, setFunnelFilter] = useState<FunnelStatus | "all">("all");

  const anyResearching = properties.some((p) => p.status === "researching");

  // Poll only while something is researching — on-demand, no idle polling.
  useEffect(() => {
    if (!anyResearching) return;
    let active = true;
    const interval = setInterval(() => {
      void (async () => {
        try {
          const res = await fetch("/api/properties", { cache: "no-store" });
          if (!res.ok) return;
          const data = (await res.json()) as { properties: PropertySummary[] };
          if (active) setProperties(data.properties);
        } catch {
          // transient network error — keep polling
        }
      })();
    }, 4000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [anyResearching]);

  const sorted = useMemo(() => {
    const list = [...properties];
    list.sort((a, b) =>
      sort === "score"
        ? (b.overallScore ?? -1) - (a.overallScore ?? -1)
        : b.createdAt.localeCompare(a.createdAt),
    );
    return list;
  }, [properties, sort]);

  // Only show funnel-stage chips for stages that actually exist in the list.
  const funnelPresent = useMemo(() => {
    const present = new Set<FunnelStatus>(properties.map((p) => p.funnelStatus));
    return FUNNEL_STATUSES.filter((f) => f !== "none" && present.has(f));
  }, [properties]);

  const visible = useMemo(
    () =>
      funnelFilter === "all"
        ? sorted
        : sorted.filter((p) => p.funnelStatus === funnelFilter),
    [sorted, funnelFilter],
  );

  const addButton = (
    <Link href="/add">
      <Button>
        <PlusIcon className="h-4 w-4" />
        Add property
      </Button>
    </Link>
  );

  return (
    <div>
      <PageHeader
        title="Properties"
        subtitle={
          properties.length > 0
            ? `${properties.length} researched ${properties.length === 1 ? "property" : "properties"}`
            : "Research a Funda listing to start comparing."
        }
        action={properties.length > 0 ? addButton : undefined}
      />

      {properties.length === 0 ? (
        <EmptyState
          icon={<HomeIcon className="h-10 w-10" />}
          title="No properties yet"
          message="Paste a Funda listing and huischeck runs commute, erfpacht and neighbourhood due-diligence into one scored report."
          action={addButton}
        />
      ) : (
        <>
          <div className="mb-4 flex items-center gap-1 text-sm">
            <span className="mr-1 text-ink-soft">Sort</span>
            {(["score", "recent"] as SortKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setSort(key)}
                className={cx(
                  "flex min-h-[44px] cursor-pointer items-center rounded-lg px-3 font-medium transition-colors",
                  sort === key
                    ? "bg-brand-50 text-brand-700"
                    : "text-ink-soft hover:bg-surface-2",
                )}
              >
                {key === "score" ? "Score" : "Recent"}
              </button>
            ))}
          </div>
          {funnelPresent.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-1 text-sm">
              <span className="mr-1 text-ink-soft">Stage</span>
              {(["all", ...funnelPresent] as (FunnelStatus | "all")[]).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFunnelFilter(key)}
                    className={cx(
                      "flex min-h-[44px] cursor-pointer items-center rounded-lg px-3 font-medium transition-colors",
                      funnelFilter === key
                        ? "bg-brand-50 text-brand-700"
                        : "text-ink-soft hover:bg-surface-2",
                    )}
                  >
                    {key === "all" ? "All" : FUNNEL_LABELS[key]}
                  </button>
                ),
              )}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
