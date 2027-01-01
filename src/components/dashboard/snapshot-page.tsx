import type { ReactNode } from "react";
import { loadCompanySnapshot } from "@/company/snapshot/load";
import type { CompanySnapshot } from "@/company/snapshot/schema";
import type { AvailableSnapshot } from "@/company/snapshot/quality-report";

export function DatasetUnavailable({ snapshot }: { snapshot: Extract<CompanySnapshot, { status: "invalid" }> }) {
  return (
    <section className="rounded-lg border border-border bg-card p-6">
      <h1 className="text-2xl font-semibold">Dataset unavailable</h1>
      <ul className="mt-3 list-inside list-disc text-muted-foreground">
        {snapshot.issues.map((issue, index) => (
          <li key={index}>{issue.path && <strong>{issue.path} </strong>}{issue.message}</li>
        ))}
      </ul>
    </section>
  );
}

export async function SnapshotPage({ render }: { render: (snapshot: AvailableSnapshot) => ReactNode }) {
  const snapshot = await loadCompanySnapshot();
  return snapshot.status === "invalid" ? <DatasetUnavailable snapshot={snapshot} /> : render(snapshot);
}
