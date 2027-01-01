import { formatInr } from "@/company/analytics/format";
import Link from "next/link";
import type { FinancialYearResult, RevenueGrowth } from "@/company/analytics/schema";
import type { CanonicalFiling, QualityFlag } from "@/company/preprocessing/schema";
import { PerformanceCharts } from "./performance-charts";

const growthReasons: Record<Extract<RevenueGrowth, { status: "unavailable" }>["reason"], string> = {
  no_prior_year: "First year in dataset",
  missing_prior_accounts: "Prior accounts missing",
  conflicted_prior_accounts: "Prior accounts conflicted",
  zero_baseline: "Prior revenue was zero",
  anomaly: "Flagged for review",
};

const paisePerCrore = 1_000_000_000;

export function FinancialOverview({ years, flags, filings = [] }: {
  years: FinancialYearResult[];
  flags: QualityFlag[];
  filings?: CanonicalFiling[];
}) {
  const sourceRows = new Map(filings.map(({ reported, sources }) => [reported.id, sources[0].row]));
  const outliers = new Set(flags.filter(({ code }) => code === "revenue_outlier").flatMap(({ financialYears }) => financialYears));
  const points = years.map((result) => ({
    year: result.year,
    revenue: result.status === "reported" ? result.revenuePaise / paisePerCrore : null,
    profit: result.status === "reported" ? result.profitPaise / paisePerCrore : null,
    review: outliers.has(result.year),
  }));
  return years.length > 0 ? (
    <section className="mb-4 min-w-0 rounded-lg border border-border bg-card p-4">
      <h2 className="text-lg font-semibold">Performance analysis</h2>
      {points.some(({ revenue }) => revenue !== null) && (
        <div className="mt-4">
          <PerformanceCharts points={points} animate={false} />
          {(points.some(({ revenue }) => revenue === null) || outliers.size > 0) && (
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {points.some(({ revenue }) => revenue === null) && "Chart gaps indicate unavailable accounts. "}
              {outliers.size > 0 && `Amber markers flag reported revenue for review in FY ${[...outliers].join(", ")}.`}
            </p>
          )}
        </div>
      )}
      <div className="mt-5 overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring" role="region" aria-label="Financial results by year" tabIndex={0}>
        <table className="w-full min-w-[35rem] text-left text-sm tabular-nums">
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="pr-3 pb-3">Financial year</th>
              <th scope="col" className="pr-3 pb-3">Revenue</th>
              <th scope="col" className="pr-3 pb-3">Profit / loss</th>
              <th scope="col" className="pb-3">Revenue growth</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {years.map((result) => (
              <tr key={result.year} className={outliers.has(result.year) ? "bg-amber-50" : result.status !== "reported" ? "bg-muted/55" : undefined}>
                <th scope="row" className="py-2 pr-3 font-medium">{result.year}</th>
                {result.status === "reported" ? (
                  <>
                    <td className="py-2 pr-3">
                      {formatInr(result.revenuePaise)}
                      {outliers.has(result.year) && <span className="ml-2 text-xs font-medium text-amber-800">Review</span>}
                      {sourceRows.has(result.filingId) && <Link href={`/filings#filing-${sourceRows.get(result.filingId)}`} className="mt-0.5 block text-xs font-medium text-primary underline underline-offset-2">Source {result.filingId}</Link>}
                    </td>
                    <td className={`py-2 pr-3 ${result.profitPaise < 0 ? "text-red-800" : result.profitPaise > 0 ? "text-green-800" : ""}`}>{formatInr(result.profitPaise)}</td>
                    <td className="py-2">
                      {result.revenueGrowth.status === "available"
                        ? `${result.revenueGrowth.percent.toFixed(1)}%`
                        : growthReasons[result.revenueGrowth.reason]}
                    </td>
                  </>
                ) : (
                  <td colSpan={3} className="py-2 text-muted-foreground">
                    {result.status === "missing" ? "Accounts missing from dataset" : "Accounts filings conflict"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  ) : (
    <p className="mb-4 rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
      This dataset has no financial years available for performance analysis.
    </p>
  );
}
