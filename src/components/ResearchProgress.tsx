"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/form";
import { AlertIcon, CheckIcon, SpinnerIcon } from "@/components/icons";
import { Banner, SectionCard } from "@/components/ui";
import { cx } from "@/lib/format";
import type { ProgressStep, PropertyStatus } from "@/lib/types";

const STEPS: { key: ProgressStep; label: string }[] = [
  { key: "geocode", label: "Resolving the address" },
  { key: "research", label: "Commute, erfpacht, neighbourhood & amenities" },
  { key: "scoring", label: "Scoring & hard gates" },
  { key: "report", label: "Writing the report" },
];

const SUBTASKS = [
  "Commute times (Routes API)",
  "Erfpacht assessment",
  "Neighbourhood & safety",
  "Nearby supermarket & station",
];

const STALL_MS = 5 * 60 * 1000;

/** SQLite datetime('now') is UTC with a space — parse it as UTC. */
function sqliteUtcToMs(s: string): number {
  const t = new Date(`${s.replace(" ", "T")}Z`).getTime();
  return Number.isNaN(t) ? Date.now() : t;
}

export function ResearchProgress({
  propertyId,
  initialStep,
  updatedAt,
}: {
  propertyId: number;
  initialStep: ProgressStep;
  updatedAt: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState<ProgressStep>(initialStep);
  const [now, setNow] = useState(() => Date.now());
  const [rerunning, setRerunning] = useState(false);

  useEffect(() => {
    let active = true;
    const poll = setInterval(() => {
      void (async () => {
        try {
          const res = await fetch(`/api/properties/${propertyId}`, {
            cache: "no-store",
          });
          if (!res.ok) return;
          const data = (await res.json()) as {
            property?: { status: PropertyStatus; progressStep: ProgressStep };
          };
          if (!active || !data.property) return;
          setStep(data.property.progressStep);
          if (data.property.status !== "researching") {
            clearInterval(poll);
            router.refresh();
          }
        } catch {
          // transient — keep polling
        }
      })();
    }, 2500);
    const tick = setInterval(() => setNow(Date.now()), 15000);
    return () => {
      active = false;
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [propertyId, router]);

  const currentIndex =
    step === "done" ? STEPS.length : STEPS.findIndex((s) => s.key === step);
  // Stall = no *progress* for a while. Compare against updatedAt (bumped on
  // every pipeline step and on re-run), not createdAt — otherwise re-running an
  // old property flags "stalled" from second zero.
  const stalled = now - sqliteUtcToMs(updatedAt) > STALL_MS;

  async function rerun() {
    setRerunning(true);
    try {
      await fetch(`/api/properties/${propertyId}/rerun`, { method: "POST" });
      router.refresh();
    } catch {
      setRerunning(false);
    }
  }

  return (
    <SectionCard title="Researching this property">
      <Banner tone="brand" className="mb-4">
        You can safely leave this page — the research runs in the background and
        keeps going. The dashboard updates itself, and this page shows the
        finished report whenever you come back.
      </Banner>

      <ol className="flex flex-col gap-1">
        {STEPS.map((s, i) => {
          const done = i < currentIndex;
          const active = i === currentIndex;
          return (
            <li key={s.key}>
              <div className="flex items-center gap-3 py-1.5">
                <span
                  className={cx(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
                    done && "border-pass bg-pass-soft text-pass",
                    active && "border-brand-500 bg-brand-50 text-brand-600",
                    !done && !active && "border-line bg-surface-2 text-ink-faint",
                  )}
                >
                  {done ? (
                    <CheckIcon className="h-4 w-4" />
                  ) : active ? (
                    <SpinnerIcon className="h-4 w-4 animate-spin" />
                  ) : (
                    <span className="tnum text-xs font-semibold">{i + 1}</span>
                  )}
                </span>
                <span
                  className={cx(
                    "text-sm",
                    done && "text-ink-soft",
                    active && "font-semibold text-ink",
                    !done && !active && "text-ink-faint",
                  )}
                >
                  {s.label}
                </span>
              </div>
              {s.key === "research" && active && (
                <ul className="mb-1 ml-10 flex flex-col gap-0.5">
                  {SUBTASKS.map((t) => (
                    <li key={t} className="text-xs text-ink-soft">
                      · {t}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>

      {stalled && (
        <div className="mt-4 flex flex-col gap-2">
          <Banner tone="warn" icon={<AlertIcon className="h-4 w-4" />}>
            This is taking unusually long — the research may have stalled (for
            example if the dev server was restarted mid-run). Re-run it below.
          </Banner>
          <div>
            <Button variant="secondary" onClick={rerun} loading={rerunning}>
              Re-run research
            </Button>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
