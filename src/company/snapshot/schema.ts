import { z } from "zod";
import { financialYearSchema } from "../ingestion/schemas";
import { canonicalFilingSchema, qualityFlagSchema } from "../preprocessing/schema";
import { financialYearResultSchema, summaryPointSchema, timelineEventSchema } from "../analytics/schema";

const validationIssue = z.object({
  path: z.string(),
  message: z.string().min(1),
});

const rejectedFiling = z.object({
  row: z.int().positive(),
  filingId: z.string().optional(),
  issues: z.array(validationIssue).min(1),
});

export const SNAPSHOT_VERSION = 2;
const version = z.object({
  schemaVersion: z.literal(SNAPSHOT_VERSION),
  datasetFingerprint: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
});

const available = version.extend({
  datasetFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  company: z.object({ name: z.string().min(1), sourceNote: z.string().optional() }),
  rawRowCount: z.int().nonnegative(),
  filings: z.array(canonicalFilingSchema),
  financialYears: z.array(financialYearResultSchema),
  latestReportedFinancialYear: financialYearSchema.nullable(),
  timeline: z.array(timelineEventSchema),
  executiveSummary: z.array(summaryPointSchema),
  qualityFlags: z.array(qualityFlagSchema),
});

export const companySnapshotSchema = z.discriminatedUnion("status", [
  version.extend({ status: z.literal("invalid"), issues: z.array(validationIssue).min(1) }),
  available.extend({
    status: z.literal("empty"),
    filings: z.tuple([]),
    financialYears: z.tuple([]),
    latestReportedFinancialYear: z.null(),
    timeline: z.tuple([]),
    executiveSummary: z.tuple([]),
    rejectedFilings: z.array(rejectedFiling),
  }),
  available.extend({
    status: z.literal("partial"),
    filings: z.array(canonicalFilingSchema).min(1),
    rejectedFilings: z.array(rejectedFiling).min(1),
  }),
  available.extend({
    status: z.literal("ready"),
    filings: z.array(canonicalFilingSchema).min(1),
    rejectedFilings: z.tuple([]),
  }),
]);

export type CompanySnapshot = z.infer<typeof companySnapshotSchema>;
