import type { Metadata } from "next";
import { SettingsForm } from "@/components/SettingsForm";
import { PageHeader } from "@/components/ui";
import { getAppSettings, getReferenceLocations } from "@/db/settings-repo";
import { getApiKeyStatus } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings — huischeck" };

export default function SettingsPage() {
  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Reference locations, commute gates, scoring weights and API keys."
      />
      <SettingsForm
        initialSettings={getAppSettings()}
        initialLocations={getReferenceLocations()}
        apiKeys={getApiKeyStatus()}
      />
    </div>
  );
}
