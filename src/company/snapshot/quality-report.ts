import type { CompanySnapshot } from "./schema";

export type AvailableSnapshot = Exclude<CompanySnapshot, { status: "invalid" }>;

interface FilingReference {
  id: string;
  row?: number;
  detail?: string;
}

export interface QualityReportItem {
  title: string;
  description: string;
  references: FilingReference[];
}

export function getQualityReport(snapshot: AvailableSnapshot) {
  const currency = new Map<string, FilingReference[]>();
  const refsById = new Map<string, FilingReference[]>();
  const dates: FilingReference[] = [];
  const duplicates: FilingReference[] = [];
  const revisions: QualityReportItem[] = [];
  let duplicateRows = 0;

  for (const filing of snapshot.filings) {
    const sources = filing.sources.map(({ row, reported }) => ({ id: reported.id, row }));
    refsById.set(filing.reported.id, [...(refsById.get(filing.reported.id) ?? []), ...sources]);
    if (sources.length > 1) {
      duplicateRows += sources.length - 1;
      duplicates.push(...sources);
    }
    for (const { row, reported } of filing.sources) {
      if (reported.filed !== filing.filedOn) {
        dates.push({ id: reported.id, row, detail: `${reported.filed} → ${filing.filedOn}` });
      }
      if (reported.form === "Accounts") {
        const references = currency.get(reported.unit) ?? [];
        references.push({ id: reported.id, row });
        currency.set(reported.unit, references);
      }
    }
  }

  for (const filing of snapshot.filings) {
    if (filing.status !== "superseded") continue;
    revisions.push({
      title: `${filing.reported.form} for FY ${filing.reported.financial_year}`,
      description: `${filing.supersededBy} was selected as the explicit revision. ${filing.reported.id} remains in the filing history as superseded.`,
      references: [filing.reported.id, filing.supersededBy].flatMap((id) => refsById.get(id) ?? [{ id }]),
    });
  }

  const handled: QualityReportItem[] = [];
  if (currency.size) {
    handled.push({
      title: currency.size > 1 ? "Mixed currency units" : "Currency normalization",
      description: `Accounts reported in ${[...currency.keys()].join(", ")} were converted to INR paise for calculations. The original units and figures are available in each filing.`,
      references: [...currency].flatMap(([unit, references]) => references.map((reference) => ({ ...reference, detail: unit }))),
    });
  }
  if (dates.length) handled.push({
    title: "Date normalization",
    description: `Converted ${dates.length} source ${dates.length === 1 ? "date" : "dates"} to YYYY-MM-DD and retained the original text.`,
    references: dates,
  });
  if (duplicateRows) handled.push({
    title: "Duplicate filings",
    description: `Merged ${duplicateRows} equivalent duplicate ${duplicateRows === 1 ? "row" : "rows"} after normalization and retained each source reference.`,
    references: duplicates,
  });
  handled.push(...revisions);

  const missingYears = snapshot.financialYears.filter(({ status }) => status === "missing").map(({ year }) => year);
  const review: QualityReportItem[] = snapshot.qualityFlags.map(({ code, message, filingIds }) => ({
    title: ({
      revenue_outlier: "Unusual reported revenue",
      revenue_step_change: "Large change in revenue",
      loan_chronology: "Loan chronology",
      filing_id_conflict: "Conflicting filing ID",
      filing_period_conflict: "Conflicting period filings",
    } as Record<string, string>)[code] ?? "Filing review",
    description: message,
    references: filingIds.flatMap((id) => refsById.get(id) ?? [{ id }]),
  }));
  if (missingYears.length) {
    const missing = new Set(missingYears);
    review.unshift({
      title: "Missing accounts",
      description: `Accounts are absent from this dataset for ${missingYears.map((year) => `FY ${year}`).join(", ")}.`,
      references: snapshot.filings.flatMap(({ reported }) =>
        reported.financial_year && missing.has(reported.financial_year) ? refsById.get(reported.id) ?? [] : []),
    });
  }
  return { handled, review, missingYears, duplicateRows, revisionCount: revisions.length, currencyUnits: [...currency.keys()] };
}
