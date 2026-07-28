import type { Metadata } from "next";
import { CompareView } from "@/components/CompareView";
import { PageHeader } from "@/components/ui";
import { listPropertySummaries } from "@/db/property-repo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Compare — huischeck" };

export default function ComparePage() {
  return (
    <div>
      <PageHeader
        title="Compare"
        subtitle="Line up 2–3 researched properties side by side."
      />
      <CompareView summaries={listPropertySummaries()} />
    </div>
  );
}
