import type { CanonicalFiling, QualityFlag } from "../preprocessing/schema";
import type { FinancialYearResult } from "./schema";

// A review threshold for sparse filings, with no dataset-specific calibration.
const REVENUE_RATIO = 3;

function substantiallyAbove(high: number, low: number): boolean {
  return high > low && high >= low * REVENUE_RATIO;
}

export function detectRevenueAnomalies(years: FinancialYearResult[]) {
  const flags: QualityFlag[] = [];
  const isolated = new Set<string>();
  const excludedComparisons = new Set<string>();

  for (let index = 1; index < years.length - 1; index++) {
    const [previous, current, next] = years.slice(index - 1, index + 2);
    if (previous.status !== "reported" || current.status !== "reported" || next.status !== "reported") continue;
    const left = previous.revenuePaise;
    const value = current.revenuePaise;
    const right = next.revenuePaise;
    const spike = substantiallyAbove(value, left) && substantiallyAbove(value, right);
    const trough = substantiallyAbove(left, value) && substantiallyAbove(right, value);
    if (!spike && !trough) continue;

    isolated.add(current.year);
    excludedComparisons.add(current.year);
    excludedComparisons.add(next.year);
    flags.push({
      code: "revenue_outlier",
      message: `FY ${current.year} reports a revenue ${spike ? "spike" : "trough"} relative to both adjacent years. Verify the reported figure and unit.`,
      filingIds: [current.filingId, previous.filingId, next.filingId],
      financialYears: [current.year],
    });
  }

  for (let index = 1; index < years.length; index++) {
    const previous = years[index - 1];
    const current = years[index];
    if (previous.status !== "reported" || current.status !== "reported") continue;
    if (isolated.has(previous.year) || isolated.has(current.year)) continue;
    const low = Math.min(previous.revenuePaise, current.revenuePaise);
    const high = Math.max(previous.revenuePaise, current.revenuePaise);
    if (low === 0 || !substantiallyAbove(high, low)) continue;

    excludedComparisons.add(current.year);
    flags.push({
      code: "revenue_step_change",
      message: `Reported revenue changed by a factor of ${REVENUE_RATIO} or more between FY ${previous.year} and FY ${current.year}. Verify the figures before interpreting growth.`,
      filingIds: [previous.filingId, current.filingId],
      financialYears: [previous.year, current.year],
    });
  }
  flags.sort((a, b) => (a.financialYears.at(-1) ?? "").localeCompare(b.financialYears.at(-1) ?? ""));
  return { flags, excludedComparisons };
}

export function detectLoanChronology(filings: CanonicalFiling[]): QualityFlag[] {
  const registrations = new Map<string, CanonicalFiling[]>();
  const repayments: { filing: CanonicalFiling; key: string }[] = [];
  for (const filing of filings) {
    const { reported, status, amountsPaise } = filing;
    if (status !== "selected" || amountsPaise.amount === undefined) continue;
    if (reported.form !== "Loan registered" && reported.form !== "Loan repaid") continue;
    const key = JSON.stringify([reported.lender.trim().replace(/\s+/g, " ").toLowerCase(), amountsPaise.amount]);
    if (reported.form === "Loan repaid") {
      repayments.push({ filing, key });
    } else {
      const group = registrations.get(key);
      if (group) group.push(filing);
      else registrations.set(key, [filing]);
    }
  }

  return repayments.flatMap(({ filing, key }) => {
    const matching = registrations.get(key);
    if (!matching || matching.some((registration) => registration.filedOn <= filing.filedOn)) return [];
    return [{
      code: "loan_chronology",
      message: `Repayment filing ${filing.reported.id} predates every registration with the same reported lender and amount. The relationship and loan status are undetermined.`,
      filingIds: [filing.reported.id, ...matching.map(({ reported }) => reported.id)],
      financialYears: [],
    }];
  });
}
