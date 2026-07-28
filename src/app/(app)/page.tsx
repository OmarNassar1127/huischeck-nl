import { Dashboard } from "@/components/Dashboard";
import { listPropertySummaries } from "@/db/property-repo";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  return <Dashboard initial={listPropertySummaries()} />;
}
