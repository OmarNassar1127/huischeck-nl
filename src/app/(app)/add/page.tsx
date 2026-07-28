import type { Metadata } from "next";
import { AddPropertyForm } from "@/components/AddPropertyForm";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Add a property — huischeck" };

export default function AddPage() {
  return (
    <div>
      <PageHeader
        title="Add a property"
        subtitle="Paste a Funda listing, review the parsed facts, then run the due-diligence."
      />
      <AddPropertyForm />
    </div>
  );
}
