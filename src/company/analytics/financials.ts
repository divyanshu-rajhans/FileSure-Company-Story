import type { CanonicalFiling } from "../preprocessing/schema";
import type { FinancialYearResult, ReportedFinancialYear } from "./schema";

export function buildFinancialYears(filings: CanonicalFiling[]): FinancialYearResult[] {
  const years = filings.flatMap(({ reported }) => reported.financial_year === null
    ? []
    : [Number(reported.financial_year.slice(0, 4))]).sort((a, b) => a - b);
  if (years.length === 0) return [];

  const accountsByYear = new Map<string, CanonicalFiling[]>();
  for (const filing of filings) {
    if (filing.reported.form !== "Accounts" || filing.status === "superseded") continue;
    const year = filing.reported.financial_year;
    const group = accountsByYear.get(year);
    if (group) group.push(filing);
    else accountsByYear.set(year, [filing]);
  }

  const results: FinancialYearResult[] = [];
  const last = years[years.length - 1];
  for (let start = years[0]; start <= last; start++) {
    const year = `${String(start).padStart(4, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
    const accounts = accountsByYear.get(year) ?? [];
    const [filing] = accounts;
    if (accounts.length === 0) {
      results.push({ year, status: "missing" });
    } else if (accounts.length !== 1 || filing.status !== "selected") {
      results.push({ year, status: "conflicted", filingIds: [...new Set(accounts.map(({ reported }) => reported.id))] });
    } else {
      const { revenue, profit } = filing.amountsPaise;
      if (revenue === undefined || profit === undefined) {
        throw new Error(`Selected accounts lack normalized amounts for filing ${filing.reported.id}.`);
      }
      const result: ReportedFinancialYear = {
        year,
        status: "reported",
        filingId: filing.reported.id,
        revenuePaise: revenue,
        profitPaise: profit,
        profitMarginPercent: revenue === 0 ? null : (profit / revenue) * 100,
        revenueGrowth: { status: "unavailable", reason: "no_prior_year" },
      };
      results.push(result);
    }
  }
  return results;
}

export function applyRevenueGrowth(
  years: FinancialYearResult[],
  excludedComparisons: ReadonlySet<string>,
): FinancialYearResult[] {
  return years.map((current, index) => {
    if (current.status !== "reported") return current;
    const previous = years[index - 1];
    if (!previous) return current;
    if (previous.status === "missing") {
      return { ...current, revenueGrowth: { status: "unavailable", reason: "missing_prior_accounts" } };
    }
    if (previous.status === "conflicted") {
      return { ...current, revenueGrowth: { status: "unavailable", reason: "conflicted_prior_accounts" } };
    }
    if (excludedComparisons.has(current.year)) {
      return { ...current, revenueGrowth: { status: "unavailable", reason: "anomaly" } };
    }
    if (previous.revenuePaise === 0) {
      return { ...current, revenueGrowth: { status: "unavailable", reason: "zero_baseline" } };
    }
    const percent = ((current.revenuePaise - previous.revenuePaise) / previous.revenuePaise) * 100;
    return { ...current, revenueGrowth: { status: "available", percent } };
  });
}
