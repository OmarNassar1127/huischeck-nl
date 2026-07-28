"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FUNNEL_LABELS } from "@/components/FunnelBadge";
import { Button, Field, Select, TextArea, TextInput } from "@/components/form";
import { CheckIcon } from "@/components/icons";
import { SectionCard } from "@/components/ui";
import { parseDutchAmount } from "@/lib/format";
import { FUNNEL_STATUSES, type FunnelStatus } from "@/lib/types";

/**
 * Track where you actually are with a house — interested → viewing → bid → won,
 * plus the bid amount and free-text notes. Orthogonal to the research state.
 */
export function FunnelControls({
  propertyId,
  status,
  bidAmount,
  notes,
}: {
  propertyId: number;
  status: FunnelStatus;
  bidAmount: number | null;
  notes: string | null;
}) {
  const router = useRouter();
  const [s, setS] = useState<FunnelStatus>(status);
  const [bid, setBid] = useState(bidAmount === null ? "" : String(bidAmount));
  const [note, setNote] = useState(notes ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const showBid = s === "bid_placed" || s === "won" || s === "lost";

  async function save() {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch(`/api/properties/${propertyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          funnelStatus: s,
          bidAmount: showBid ? parseDutchAmount(bid) : null,
          notes: note.trim() === "" ? null : note.trim(),
        }),
      });
      if (res.ok) {
        setSaved(true);
        router.refresh();
      }
    } catch {
      // leave the form as-is; the user can retry
    } finally {
      setSaving(false);
    }
  }

  return (
    <SectionCard title="Where I'm at">
      <div className="flex flex-col gap-3">
        <Field label="Status" htmlFor="funnel-status">
          <Select
            id="funnel-status"
            value={s}
            onChange={(e) => {
              setS(e.target.value as FunnelStatus);
              setSaved(false);
            }}
          >
            {FUNNEL_STATUSES.map((f) => (
              <option key={f} value={f}>
                {FUNNEL_LABELS[f]}
              </option>
            ))}
          </Select>
        </Field>

        {showBid && (
          <Field label="Bid amount (€)" htmlFor="funnel-bid">
            <TextInput
              id="funnel-bid"
              inputMode="numeric"
              value={bid}
              placeholder="e.g. 450.000"
              onChange={(e) => {
                setBid(e.target.value);
                setSaved(false);
              }}
            />
          </Field>
        )}

        <Field
          label="Notes"
          htmlFor="funnel-notes"
          hint="Viewing impressions, reminders — anything."
        >
          <TextArea
            id="funnel-notes"
            rows={3}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setSaved(false);
            }}
          />
        </Field>

        <div className="flex items-center gap-3">
          <Button onClick={save} loading={saving}>
            Save
          </Button>
          {saved && (
            <span className="inline-flex items-center gap-1 text-sm text-pass">
              <CheckIcon className="h-4 w-4" />
              Saved
            </span>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
