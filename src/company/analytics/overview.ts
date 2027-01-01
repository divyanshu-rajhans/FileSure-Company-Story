import type { QualityFlag } from "../preprocessing/schema";
import { formatInr } from "./format";
import type { ReportedFinancialYear } from "./schema";

export function getRevenueReviewYears(flags: QualityFlag[]) {
  return new Set(flags.flatMap(({ code, financialYears }) =>
    code === "revenue_outlier" || code === "revenue_step_change" ? financialYears : [],
  ));
}

export function getProfitTurningPoints(accounts: ReportedFinancialYear[], reviewYears: ReadonlySet<string>) {
  const latest = accounts.at(-1);
  const setback = accounts.findLast(({ year, profitPaise }) => !reviewYears.has(year) && profitPaise < 0);
  const recovery = setback && accounts.find(({ year, profitPaise }) =>
    year > setback.year && !reviewYears.has(year) && profitPaise > 0,
  );
  return { latest, setback, recovery };
}

export function getFinancialInsights(accounts: ReportedFinancialYear[], reviewYears: ReadonlySet<string>) {
  const { latest, setback, recovery } = getProfitTurningPoints(accounts, reviewYears);
  if (!latest) return { revenue: undefined, profit: undefined, margin: undefined };

  const previous = accounts.findLast(({ year }) => year < latest.year && !reviewYears.has(year));
  const latestUnderReview = reviewYears.has(latest.year);
  const revenue = latestUnderReview
    ? `FY ${latest.year} reported ${formatInr(latest.revenuePaise)} in sales. Verify that figure before judging the trend.`
    : previous
      ? `Sales ${latest.revenuePaise > previous.revenuePaise ? "rose" : latest.revenuePaise < previous.revenuePaise ? "fell" : "were unchanged"} from ${formatInr(previous.revenuePaise)} in FY ${previous.year} to ${formatInr(latest.revenuePaise)} in FY ${latest.year}, the two most recent years without a review flag.`
      : `Sales were ${formatInr(latest.revenuePaise)} in FY ${latest.year}. There are too few comparable figures to show a trend.`;

  const result = latest.profitPaise === 0 ? "broke even" : `${latest.profitPaise > 0 ? "earned" : "lost"} ${formatInr(Math.abs(latest.profitPaise))}`;
  const profit = setback && recovery && latest.profitPaise > 0
    ? `After losing ${formatInr(Math.abs(setback.profitPaise))} in FY ${setback.year}, the company returned to profit in FY ${recovery.year}${recovery === latest ? ` and ${result}` : `. It ${result} in FY ${latest.year}`}.`
    : `The company ${result} in FY ${latest.year}. Bars below zero show years when it lost money.`;

  const marginYear = accounts.findLast(({ profitMarginPercent }) => profitMarginPercent !== null);
  const rate = marginYear?.profitMarginPercent;
  const margin = marginYear && rate != null
    ? `In FY ${marginYear.year}, the company ${rate === 0 ? "broke even" : `${rate > 0 ? "earned" : "lost"} about ${formatInr(Math.round(Math.abs(rate) * 100))} for every ₹100 in sales`}.${reviewYears.has(marginYear.year) ? " That margin uses a revenue figure requiring verification." : ""}`
    : undefined;

  return { revenue, profit: latestUnderReview ? `${profit} The latest filing requires verification.` : profit, margin };
}
