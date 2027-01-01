import type { AvailableSnapshot, QualityReportItem } from "@/company/snapshot/quality-report";
import Link from "next/link";
import { PageHeader } from "./page-header";

function QualityItems({ items, empty, sourceRows }: { items: QualityReportItem[]; empty: string; sourceRows: Map<string, number> }) {
  return items.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{empty}</p> : (
    <ul className="mt-2 divide-y divide-border">
      {items.map(({ title, description, references }, index) => (
        <li key={index} className="py-3">
          <p className="font-medium">{title}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
          {references.length > 0 && (
            <details className="mt-2 text-sm text-muted-foreground">
              <summary className="cursor-pointer">Source filings ({references.length} {references.length === 1 ? "reference" : "references"})</summary>
              <ul className="mt-1 list-disc space-y-1 pl-5 [overflow-wrap:anywhere]">
                {references.map(({ id, row, detail }, index) => (
                  <li key={index}>
                    {sourceRows.has(id) ? <Link href={`/filings#filing-${sourceRows.get(id)}`} className="font-medium text-primary underline underline-offset-2">{id}</Link> : id}
                    {row !== undefined && ` · source row ${row}`}{detail && ` · ${detail}`}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}

export function DataQuality({ handled, review, rejected, filings = [] }: {
  handled: QualityReportItem[];
  review: QualityReportItem[];
  rejected: AvailableSnapshot["rejectedFilings"];
  filings?: AvailableSnapshot["filings"];
}) {
  const sourceRows = new Map(filings.map(({ reported, sources }) => [reported.id, sources[0].row]));
  return (
    <section id="data-quality" className="mb-4 min-w-0">
      <PageHeader title="Data quality" description="Review how source records were reconciled and which filings still need verification." />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0 rounded-lg border border-border bg-card p-4">
          <h2 className="text-lg font-semibold">Handled</h2>
          <QualityItems items={handled} empty="No normalization or reconciliation actions to show." sourceRows={sourceRows} />
        </div>
        <div className="min-w-0 rounded-lg border border-border bg-card p-4">
          <h2 className={`text-lg font-semibold ${review.length > 0 || rejected.length > 0 ? "text-amber-800" : ""}`}>Requires verification</h2>
          <QualityItems items={review} empty="No unresolved issues flagged in this dataset." sourceRows={sourceRows} />
          {rejected.length > 0 && (
            <div className="mt-3 border-t border-border pt-3">
              <h3 className="font-medium">Rejected filing rows</h3>
              <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                {rejected.map(({ row, filingId, issues }) => (
                  <li key={row} className="[overflow-wrap:anywhere]">
                    <strong className="font-medium">Source row {row}{filingId && ` · ${filingId}`}</strong>
                    <ul className="list-disc pl-5">
                      {issues.map(({ path, message }, index) => <li key={index}>{path && `${path} · `}{message}</li>)}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
