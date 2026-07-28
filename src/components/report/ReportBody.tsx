"use client";

import type { ReactNode } from "react";
import { useCallback, useState } from "react";
import { Scorecard } from "@/components/report/Scorecard";
import type {
  AccordionId,
  ScorecardTile,
  SectionId,
} from "@/components/report/scorecard-data";
import { AccordionSection } from "@/components/ui";

/** One accordion section, its body pre-rendered on the server and passed in. */
export interface ReportSection {
  id: AccordionId;
  title: string;
  icon?: ReactNode;
  summary?: string;
  defaultOpen?: boolean;
  body: ReactNode;
}

/**
 * Client shell that owns the open-section set and the tile→section behaviour.
 * Renders the scorecard, the always-visible bottom line, then the accordion
 * sections. Section bodies (panels, the map) are server-rendered elements
 * handed through as `body` so this file stays a thin interaction layer.
 *
 * Clicking a tile opens its section and scrolls it into view; clicking a header
 * toggles it.
 */
export function ReportBody({
  tiles,
  sections,
  bottomLine,
}: {
  tiles: ScorecardTile[];
  sections: ReportSection[];
  bottomLine: string;
}) {
  const [open, setOpen] = useState<Set<AccordionId>>(
    () => new Set(sections.filter((s) => s.defaultOpen).map((s) => s.id)),
  );

  const toggle = useCallback((id: AccordionId) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const openAndScroll = useCallback((id: SectionId) => {
    setOpen((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    // Let the open state apply, then scroll the section into view.
    requestAnimationFrame(() => {
      document
        .getElementById(id)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <Scorecard tiles={tiles} onOpen={openAndScroll} />

      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-sm sm:p-5">
        <h2 className="mb-2 text-base font-semibold tracking-tight">
          Bottom line
        </h2>
        <p className="text-sm leading-relaxed text-ink">{bottomLine}</p>
      </section>

      {sections.map((s) => (
        <AccordionSection
          key={s.id}
          id={s.id}
          title={s.title}
          icon={s.icon}
          summary={s.summary}
          open={open.has(s.id)}
          onToggle={() => toggle(s.id)}
        >
          {s.body}
        </AccordionSection>
      ))}
    </div>
  );
}
