import Link from "next/link";
import { formatInr } from "@/company/analytics/format";
import { getFinancialInsights, getRevenueReviewYears } from "@/company/analytics/overview";
import { getQualityReport, type AvailableSnapshot } from "@/company/snapshot/quality-report";
import { CompanyOverview } from "./company-overview";
import { CompanyStory } from "./company-story";
import { CorporateMilestones } from "./corporate-milestones";
import { OverviewReveals } from "./overview-reveals";
import { PerformanceCharts, ProfitMarginChart } from "./performance-charts";

const card = "min-w-0 rounded-lg border border-border bg-card p-4";

export function DatasetOverview({ snapshot }: { snapshot: AvailableSnapshot }) {
  const { financialYears } = snapshot;
  const reported = financialYears.flatMap((year) => year.status === "reported" ? [year] : []);
  const quality = getQualityReport(snapshot);
  const qualityCounts = [
    { label: "Duplicates merged", count: quality.duplicateRows },
    { label: "Filings superseded", count: quality.revisionCount },
    { label: "Rows rejected", count: snapshot.rejectedFilings.length, needsAttention: true },
    { label: "Items to review", count: quality.review.length, needsAttention: true },
  ];
  const reviewYears = getRevenueReviewYears(snapshot.qualityFlags);
  const insights = getFinancialInsights(reported, reviewYears);
  const chartPoints = financialYears.map((year) => ({
    year: year.year,
    revenue: year.status === "reported" ? year.revenuePaise / 1_000_000_000 : null,
    profit: year.status === "reported" ? year.profitPaise / 1_000_000_000 : null,
    review: reviewYears.has(year.year),
  }));
  const marginPoints = financialYears.map((year) => ({
    year: year.year,
    margin: year.status === "reported" ? year.profitMarginPercent : null,
    review: reviewYears.has(year.year),
  }));
  const hasMargins = marginPoints.some(({ margin }) => margin !== null);
  const dataQuality = (
    <section data-overview-reveal className="grid min-w-0 content-center rounded-lg border border-border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold">Data quality summary</h2>
        <Link href="/data-quality" className="text-sm font-medium text-primary underline underline-offset-4">View quality details</Link>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {qualityCounts.map(({ label, count, needsAttention }) => (
          <div key={label} className={`flex min-w-0 flex-col gap-1 rounded-lg border px-2 py-2 ${needsAttention && count > 0 ? "border-amber-200 bg-amber-50" : "border-border bg-background"}`}>
            <dt className="text-xs leading-snug text-muted-foreground">{label}</dt>
            <dd className="order-first text-xl font-semibold tabular-nums leading-none">{count}</dd>
          </div>
        ))}
      </dl>
    </section>
  );

  return (
    <OverviewReveals>
      <CompanyOverview snapshot={snapshot} companyStory={<CompanyStory snapshot={snapshot} reviewYears={reviewYears} />} dataQuality={dataQuality} financialJourney={(
        <section data-overview-reveal className={card}>
          <h2 className="text-lg font-semibold">Financial journey</h2>
          {financialYears.length ? (
            <table className="mt-2 w-full text-left text-sm tabular-nums sm:table-fixed">
              <thead>
                <tr className="text-muted-foreground">
                  <th scope="col" className="pb-2 pr-2">FY</th>
                  <th scope="col" className="pb-2 pr-2">Revenue</th>
                  <th scope="col" className="pb-2 pr-2">Profit / loss</th>
                  <th scope="col" className="pb-2">Profit margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {financialYears.map((year) => {
                  const missing = year.status === "missing";
                  const underReview = year.status === "reported" && reviewYears.has(year.year);
                  const latest = year.year === snapshot.latestReportedFinancialYear;
                  const highlight = underReview ? "bg-amber-50" : latest ? "bg-primary/[0.08]" : missing ? "bg-muted/55" : undefined;
                  const yearColor = underReview ? "font-semibold text-amber-900" : latest ? "font-semibold text-primary" : missing ? "font-medium text-muted-foreground" : "font-medium";

                  return (
                    <tr key={year.year} className={highlight}>
                      <th scope="row" className={`py-1.5 pr-2 ${yearColor}`}>{year.year}</th>
                      {year.status === "reported" ? (
                        <>
                        <td className={`pr-2 ${underReview ? "text-amber-900" : ""}`}>
                          {formatInr(year.revenuePaise)}{underReview && <> <span className="inline-block text-xs font-medium">Verify figures</span></>}
                        </td>
                        <td className={`pr-2 ${year.profitPaise > 0 ? "text-green-800" : year.profitPaise < 0 ? "text-red-800" : "text-muted-foreground"}`}>{formatInr(year.profitPaise)}</td>
                        <td className={underReview ? "text-amber-900" : undefined}>{year.profitMarginPercent === null ? "—" : `${year.profitMarginPercent.toFixed(2)}%`}</td>
                        </>
                    ) : <td colSpan={3} className="text-muted-foreground">{missing ? "Accounts missing" : "Conflicting accounts"}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <p className="mt-2 text-sm text-muted-foreground">No financial years recorded.</p>}
        </section>
      )} />
      {reported.length > 0 && (
        <section data-overview-reveal className={`${card} mb-4`}>
          <h2 className="mb-3 text-lg font-semibold">Financial trends</h2>
          <PerformanceCharts points={chartPoints} revenueInsight={insights.revenue} profitInsight={insights.profit} />
          {(reviewYears.size > 0 || financialYears.some(({ status }) => status !== "reported")) && (
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Gaps show unavailable accounts. Amber markers identify revenue figures requiring review.
            </p>
          )}
        </section>
      )}
      <div className="mb-4 grid gap-4 md:grid-cols-2">
        <CorporateMilestones snapshot={snapshot} />
        <section data-overview-reveal className={card}>
          <h2 className="mb-3 text-lg font-semibold">Profit margin trend</h2>
          {hasMargins ? (
            <>
              <ProfitMarginChart points={marginPoints} />
              {insights.margin && <p className="mt-2 text-sm leading-snug text-foreground">{insights.margin}</p>}
              {marginPoints.some(({ review, margin }) => review && margin !== null) && (
                <p className="mt-2 text-xs text-muted-foreground">Amber markers show margins based on revenue figures requiring review.</p>
              )}
            </>
          ) : <p className="text-sm text-muted-foreground">No profit margins are available.</p>}
        </section>
      </div>
    </OverviewReveals>
  );
}
