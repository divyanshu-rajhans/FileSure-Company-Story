import { createHash } from "node:crypto";
import { detectLoanChronology, detectRevenueAnomalies } from "../analytics/anomalies";
import { applyRevenueGrowth, buildFinancialYears } from "../analytics/financials";
import { buildExecutiveSummary } from "../analytics/summary";
import { buildTimeline } from "../analytics/timeline";
import { ingestDataset } from "../ingestion/parse";
import type { DatasetSource } from "../ingestion/source";
import { preprocessDataset } from "../preprocessing/preprocess";
import { companySnapshotSchema, SNAPSHOT_VERSION, type CompanySnapshot } from "./schema";

export async function buildCompanySnapshot(source: DatasetSource): Promise<CompanySnapshot> {
  let datasetFingerprint: string | null = null;
  const ingested = await ingestDataset({
    read: async () => {
      const contents = await source.read();
      datasetFingerprint = createHash("sha256").update(contents).digest("hex");
      return contents;
    },
  });
  const dataset = preprocessDataset(ingested);
  const metadata = { schemaVersion: SNAPSHOT_VERSION, datasetFingerprint };
  if (dataset.status === "invalid") {
    return companySnapshotSchema.parse({ ...metadata, status: dataset.status, issues: dataset.issues });
  }

  const baseYears = buildFinancialYears(dataset.filings);
  const anomalies = detectRevenueAnomalies(baseYears);
  const financialYears = applyRevenueGrowth(baseYears, anomalies.excludedComparisons);
  const latest = financialYears.findLast((year) => year.status === "reported");
  const timeline = buildTimeline(dataset.filings);
  const qualityFlags = [...dataset.qualityFlags, ...anomalies.flags, ...detectLoanChronology(dataset.filings)];
  return companySnapshotSchema.parse({
    ...metadata,
    status: dataset.status,
    company: { name: dataset.company, sourceNote: dataset.note },
    rawRowCount: dataset.rawRowCount,
    filings: dataset.filings,
    rejectedFilings: dataset.rejected,
    financialYears,
    latestReportedFinancialYear: latest?.year ?? null,
    timeline,
    executiveSummary: buildExecutiveSummary(latest, financialYears, timeline, qualityFlags),
    qualityFlags,
  });
}
