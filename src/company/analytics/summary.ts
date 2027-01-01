import type { QualityFlag } from "../preprocessing/schema";
import { formatInr } from "./format";
import type { FinancialYearResult, ReportedFinancialYear, SummaryPoint, TimelineEvent } from "./schema";

export function buildExecutiveSummary(
  latest: ReportedFinancialYear | undefined,
  years: FinancialYearResult[],
  timeline: TimelineEvent[],
  flags: QualityFlag[],
): SummaryPoint[] {
  const summary: SummaryPoint[] = [];
  if (latest) {
    const result = latest.profitPaise < 0 ? "a loss" : "a profit";
    const margin = latest.profitMarginPercent === null ? "" : ` (${latest.profitMarginPercent.toFixed(1)}% margin)`;
    summary.push({
      text: `FY ${latest.year} reported revenue of ${formatInr(latest.revenuePaise)} and ${result} of ${formatInr(Math.abs(latest.profitPaise))}${margin}.`,
      filingIds: [latest.filingId],
      financialYears: [latest.year],
    });
  } else if (years.length > 0 || timeline.length > 0) {
    summary.push({ text: "No accounts are available for a financial summary.", filingIds: [], financialYears: [] });
  }

  const selected = timeline.filter(({ status }) => status === "selected");
  const incorporation = selected.find(({ form }) => form === "Incorporation");
  const allotments = selected.filter(({ form }) => form === "Share allotment");
  const changes = selected.filter(({ form }) => form === "Director joined" || form === "Director left");
  const lastChange = changes.at(-1);
  const recentChanges = lastChange ? changes.filter(({ filedOn }) => filedOn === lastChange.filedOn) : [];
  for (const event of [incorporation, allotments.at(-1)]) {
    if (event) summary.push({ text: `${event.label} on ${event.filedOn}.`, filingIds: event.filingIds, financialYears: [] });
  }
  if (lastChange) {
    summary.push({
      text: `${recentChanges.map(({ label }) => label).join(". ")}. Filing date ${lastChange.filedOn}.`,
      filingIds: recentChanges.flatMap(({ filingIds }) => filingIds),
      financialYears: [],
    });
  }

  const missing = years.filter(({ status }) => status === "missing").map(({ year }) => year);
  if (missing.length) {
    const label = missing.length === 1 ? "FY" : "FYs";
    const yearsText = missing.length <= 3 ? `${label} ${missing.join(", ")}` : `${missing.length} financial years`;
    summary.push({
      text: `The dataset contains no accounts for ${yearsText} within the recorded financial-year range.`,
      filingIds: [],
      financialYears: missing,
    });
  }
  const latestRevenueFlag = flags.findLast(({ code }) => code.startsWith("revenue_"));
  if (latestRevenueFlag) {
    const { message, filingIds, financialYears } = latestRevenueFlag;
    summary.push({ text: message, filingIds, financialYears });
  }
  return summary;
}
