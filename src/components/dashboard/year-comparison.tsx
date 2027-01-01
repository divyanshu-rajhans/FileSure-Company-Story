"use client";

import { useState } from "react";
import { compareFinancialYears } from "@/company/analytics/compare";
import { formatInr } from "@/company/analytics/format";
import type { FinancialYearResult } from "@/company/analytics/schema";
import type { QualityFlag } from "@/company/preprocessing/schema";

function signed(value: number, format: (value: number) => string) {
  return `${value > 0 ? "+" : ""}${format(value)}`;
}

function percent(value: number) {
  return `${value.toFixed(2)}%`;
}

function accountStatus(year: FinancialYearResult) {
  if (year.status === "missing") return "Accounts missing";
  if (year.status === "conflicted") return `Accounts conflict · ${year.filingIds.join(", ")}`;
  return year.filingId;
}

export function YearComparison({ years, flags }: { years: FinancialYearResult[]; flags: QualityFlag[] }) {
  const latest = years.findLast(({ status }) => status === "reported") ?? years.at(-1);
  const earlier = years.findLast((year) => {
    const comparison = compareFinancialYears(year, latest, flags);
    return comparison.status === "available" && comparison.revenueDelta !== null;
  });
  const [baseYear, setBaseYear] = useState(earlier?.year ?? years.find(({ year }) => year !== latest?.year)?.year ?? "");
  const [targetYear, setTargetYear] = useState(latest?.year ?? "");
  const base = years.find(({ year }) => year === baseYear);
  const target = years.find(({ year }) => year === targetYear);
  const comparison = compareFinancialYears(base, target, flags);

  const metrics = [
    { label: "Revenue", format: formatInr, value: (year: FinancialYearResult) => year.status === "reported" ? year.revenuePaise : null },
    { label: "Profit / loss", format: formatInr, value: (year: FinancialYearResult) => year.status === "reported" ? year.profitPaise : null },
    { label: "Profit margin", format: percent, value: (year: FinancialYearResult) => year.status === "reported" ? year.profitMarginPercent : null },
  ];
  const onReview = comparison.reviews.length > 0;
  const unitNeedsReview = comparison.reviews.some(({ code }) => code === "revenue_outlier");
  const changes = comparison.status === "unavailable" ? ["Unavailable", "Unavailable", "Unavailable"] : [
    comparison.revenueDelta === null
      ? "Flagged for review"
      : `${signed(comparison.revenueDelta, formatInr)}${comparison.revenuePercent === null
        ? " · % unavailable at zero baseline"
        : ` (${signed(comparison.revenuePercent, percent)})`}`,
    comparison.profitDelta === null
      ? unitNeedsReview ? "Flagged for review" : "Unavailable"
      : `${signed(comparison.profitDelta, formatInr)}${comparison.profitPercent === null
        ? " · % unavailable at nonpositive baseline"
        : ` (${signed(comparison.profitPercent, percent)})`}`,
    comparison.marginPoints === null
      ? onReview ? "Flagged for review" : "Unavailable"
      : signed(comparison.marginPoints, (value) => `${value.toFixed(2)} pp`),
  ];

  return (
    <section className="mb-5 rounded-lg border border-[#425e9e]/20 bg-blue-50/50 p-4 sm:p-6">
      <h2 className="text-xl font-semibold text-[#425e9e]">Compare financial years</h2>
      {years.length < 2 || !base || !target ? (
        <p className="mt-3 text-sm text-muted-foreground">At least two financial years are needed for a comparison.</p>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium">
              Base financial year
              <select className="rounded-lg border border-border bg-card px-3 py-2" value={baseYear} onChange={(event) => setBaseYear(event.target.value)}>
                {years.map(({ year }) => <option disabled={year === targetYear} key={year} value={year}>FY {year}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Comparison financial year
              <select className="rounded-lg border border-border bg-card px-3 py-2" value={targetYear} onChange={(event) => setTargetYear(event.target.value)}>
                {years.map(({ year }) => <option disabled={year === baseYear} key={year} value={year}>FY {year}</option>)}
              </select>
            </label>
          </div>
          <button type="button" className="mt-3 rounded-lg border border-border px-3 py-2 text-sm font-medium text-primary hover:bg-muted" onClick={() => { setBaseYear(targetYear); setTargetYear(baseYear); }}>
            Swap years
          </button>
          <div aria-live="polite">
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              {[base, target].map((year) => (
                <div key={year.year} className="min-w-0">
                  <dt className="inline font-medium">FY {year.year} </dt>
                  <dd className="inline text-muted-foreground [overflow-wrap:anywhere]">{accountStatus(year)}</dd>
                </div>
              ))}
            </dl>
            {onReview && comparison.reviews.map(({ message, filingIds }) => (
              <p key={message} className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {message} Filings {filingIds.join(", ")}.
              </p>
            ))}
            {onReview && (
              <p className="mt-2 text-sm text-amber-900">
                {unitNeedsReview
                  ? "Changes are withheld pending verification of the filing’s shared revenue and profit unit."
                  : "Revenue and margin changes are withheld pending review."}
              </p>
            )}
            <div className="mt-4 overflow-x-auto" role="region" aria-label="Year comparison results" tabIndex={0}>
              <table className="w-full min-w-[30rem] text-left text-sm tabular-nums">
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="pr-3 pb-2">Metric</th>
                    <th scope="col" className="pr-3 pb-2">FY {baseYear}</th>
                    <th scope="col" className="pr-3 pb-2">FY {targetYear}</th>
                    <th scope="col" className="pb-2">Change from base</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {metrics.map(({ label, format, value }, index) => {
                    const baseValue = value(base);
                    const targetValue = value(target);
                    return (
                      <tr key={label}>
                        <th scope="row" className="py-2 pr-3 font-medium">{label}</th>
                        <td className="py-2 pr-3">{baseValue === null ? "Unavailable" : format(baseValue)}</td>
                        <td className="py-2 pr-3">{targetValue === null ? "Unavailable" : format(targetValue)}</td>
                        <td className="py-2">{changes[index]}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">Changes compare the selected years directly. Margin changes are in percentage points (pp).</p>
          </div>
        </>
      )}
    </section>
  );
}
