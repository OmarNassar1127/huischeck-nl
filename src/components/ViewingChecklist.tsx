"use client";

import { useState } from "react";
import { SectionCard } from "@/components/ui";
import { CheckIcon } from "@/components/icons";
import { cx } from "@/lib/format";
import {
  buildChecklist,
  groupChecklist,
  type ChecklistItem,
} from "@/lib/viewing-checklist";
import type { PropertyReport } from "@/lib/types";

function CheckRow({
  item,
  checked,
  onToggle,
}: {
  item: ChecklistItem;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cx(
        "flex w-full cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors",
        checked
          ? "border-pass/30 bg-pass-soft text-pass"
          : "border-line bg-surface text-ink hover:bg-surface-2",
      )}
    >
      <span
        className={cx(
          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
          checked
            ? "border-pass bg-pass text-white"
            : "border-line-strong bg-surface text-transparent",
        )}
      >
        <CheckIcon className="h-3.5 w-3.5" />
      </span>
      <span
        className={cx("flex-1 leading-snug", checked && "line-through opacity-60")}
      >
        {item.text}
      </span>
    </button>
  );
}

export function ViewingChecklist({ report }: { report: PropertyReport }) {
  const items = buildChecklist(report);
  const grouped = groupChecklist(items);
  const [checked, setChecked] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const doneCount = checked.size;
  const total = items.length;

  return (
    <SectionCard
      title="Viewing checklist"
      action={
        doneCount > 0 ? (
          <span className="text-xs font-medium text-ink-soft">
            {doneCount}/{total}
          </span>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {grouped.map(([category, catItems]) => (
          <div key={category}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">
              {category}
            </p>
            <div className="flex flex-col gap-1.5">
              {catItems.map((item) => (
                <CheckRow
                  key={item.id}
                  item={item}
                  checked={checked.has(item.id)}
                  onToggle={() => toggle(item.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
