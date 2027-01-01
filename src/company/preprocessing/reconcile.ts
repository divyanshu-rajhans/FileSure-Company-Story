import type { CanonicalFiling, NormalizedFiling, QualityFlag } from "./schema";

const representedFields = new Set(["id", "filed", "unit", "revenue", "profit", "capital_inr", "raised_inr", "amount_inr"]);
const revisionNotes = new Set(["revised", "amended", "revised filing", "amended filing"]);

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

function contentKey({ filedOn, reported, amountsPaise }: NormalizedFiling): string {
  const fields = Object.entries(reported)
    .filter(([field]) => !representedFields.has(field))
    .sort(([left], [right]) => compareText(left, right));
  return JSON.stringify([filedOn, amountsPaise, fields]);
}

export function reconcileFilings(normalized: NormalizedFiling[]): {
  filings: CanonicalFiling[];
  qualityFlags: QualityFlag[];
} {
  const filings: CanonicalFiling[] = [];
  const qualityFlags: QualityFlag[] = [];
  const byId = groupBy(normalized, ({ reported }) => reported.id);

  for (const [id, group] of byId) {
    const versions = groupBy(group, contentKey);
    const conflicted = versions.size > 1;
    for (const matching of versions.values()) {
      filings.push({
        ...matching[0],
        sources: matching.flatMap(({ sources }) => sources).sort((a, b) => a.row - b.row),
        status: conflicted ? "conflicted" : "selected",
      });
    }
    if (conflicted) {
      const financialYears = group.flatMap(({ reported }) => reported.financial_year ?? []);
      qualityFlags.push({
        code: "filing_id_conflict",
        message: `Filing ID ${id} has conflicting reported details.`,
        filingIds: [id],
        financialYears: [...new Set(financialYears)].sort(compareText),
      });
    }
  }

  // Only filings of the same form and financial year can supersede one another.
  const periodic = filings.flatMap((filing, index) => {
    const { form, financial_year: year } = filing.reported;
    return year === null ? [] : [{ filing, index, form, year }];
  });
  const periods = groupBy(periodic, ({ form, year }) => JSON.stringify([form, year]));

  for (const group of periods.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => compareText(b.filing.filedOn, a.filing.filedOn));
    const [latest, previous] = group;
    const marker = latest.filing.reported.note?.trim().toLowerCase() ?? "";
    const canSelectRevision = revisionNotes.has(marker)
      && latest.filing.filedOn !== previous.filing.filedOn
      && group.every(({ filing }) => filing.status === "selected");

    if (canSelectRevision) {
      for (const { filing, index } of group.slice(1)) {
        filings[index] = { ...filing, status: "superseded", supersededBy: latest.filing.reported.id };
      }
      continue;
    }

    for (const { filing, index } of group) {
      filings[index] = { ...filing, status: "conflicted" };
    }
    const { form, year } = latest;
    const filingIds = group.map(({ filing }) => filing.reported.id);
    qualityFlags.push({
      code: "filing_period_conflict",
      message: `Multiple ${form.toLowerCase()} filings for FY ${year} lack an unambiguous revision.`,
      filingIds: [...new Set(filingIds)].sort(compareText),
      financialYears: [year],
    });
  }

  filings.sort((a, b) =>
    compareText(a.filedOn, b.filedOn)
    || compareText(a.reported.id, b.reported.id)
    || compareText(contentKey(a), contentKey(b)),
  );
  qualityFlags.sort((a, b) =>
    compareText(a.code, b.code) || compareText(a.message, b.message),
  );
  return { filings, qualityFlags };
}
