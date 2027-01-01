import type { DatasetResult, RejectedFiling } from "../ingestion/parse";
import { normalizeFiling } from "./normalize";
import { reconcileFilings } from "./reconcile";
import type { CanonicalFiling, NormalizedFiling, QualityFlag } from "./schema";

export type PreprocessedDataset =
  | Extract<DatasetResult, { status: "invalid" }>
  | {
      status: "ready" | "partial" | "empty";
      company: string;
      note?: string;
      rawRowCount: number;
      filings: CanonicalFiling[];
      rejected: RejectedFiling[];
      qualityFlags: QualityFlag[];
    };

export function preprocessDataset(dataset: DatasetResult): PreprocessedDataset {
  if (dataset.status === "invalid") return dataset;

  const { company, note, accepted } = dataset;
  const rejected = [...dataset.rejected];
  const normalized: NormalizedFiling[] = [];
  for (const { row, filing } of accepted) {
    const result = normalizeFiling(row, filing);
    if ("issues" in result) rejected.push({ row, filingId: filing.id, issues: result.issues });
    else normalized.push(result.filing);
  }
  rejected.sort((a, b) => a.row - b.row);

  const { filings, qualityFlags } = reconcileFilings(normalized);
  let status: "ready" | "partial" | "empty" = "ready";
  if (filings.length === 0) status = "empty";
  else if (rejected.length > 0) status = "partial";

  return {
    status,
    company,
    note,
    rawRowCount: accepted.length + dataset.rejected.length,
    filings,
    rejected,
    qualityFlags,
  };
}
