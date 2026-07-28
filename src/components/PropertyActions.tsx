"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/form";
import { RefreshIcon, TrashIcon } from "@/components/icons";
import type { PropertyStatus } from "@/lib/types";

/**
 * Property-level actions. Re-run is offered for a FAILED run and for a
 * COMPLETED one (old reports gain finance/condition/gallery on a fresh run,
 * and market data behind the scores can be refreshed) — the completed case
 * confirms first. Delete is always available.
 */
export function PropertyActions({
  propertyId,
  status,
}: {
  propertyId: number;
  status: PropertyStatus;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<null | "rerun" | "delete">(null);

  async function rerun() {
    if (
      status === "complete" &&
      !window.confirm(
        "Re-run research for this property? The parsed facts are kept; commute, scores and the report are refreshed.",
      )
    ) {
      return;
    }
    setBusy("rerun");
    try {
      await fetch(`/api/properties/${propertyId}/rerun`, { method: "POST" });
      router.refresh();
    } catch {
      // ignore — the page can be refreshed manually
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (
      !window.confirm(
        "Delete this property and its report? This cannot be undone.",
      )
    ) {
      return;
    }
    setBusy("delete");
    try {
      const res = await fetch(`/api/properties/${propertyId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        router.push("/");
        router.refresh();
      } else {
        setBusy(null);
      }
    } catch {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {(status === "error" || status === "complete") && (
        <Button
          variant="secondary"
          onClick={rerun}
          loading={busy === "rerun"}
          disabled={busy !== null}
        >
          <RefreshIcon className="h-4 w-4" />
          Re-run research
        </Button>
      )}
      <Button
        variant="danger"
        onClick={remove}
        loading={busy === "delete"}
        disabled={busy !== null}
      >
        <TrashIcon className="h-4 w-4" />
        Delete
      </Button>
    </div>
  );
}
