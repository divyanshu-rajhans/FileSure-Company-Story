import { z } from "zod";
import { financialYearSchema } from "../ingestion/schemas";

export const growthSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("available"), percent: z.number() }),
  z.object({ status: z.literal("unavailable"), reason: z.enum([
    "no_prior_year", "missing_prior_accounts", "conflicted_prior_accounts", "zero_baseline", "anomaly",
  ]) }),
]);

export const financialYearResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("missing"), year: financialYearSchema }),
  z.object({
    status: z.literal("conflicted"),
    year: financialYearSchema,
    filingIds: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    status: z.literal("reported"),
    year: financialYearSchema,
    filingId: z.string().min(1),
    revenuePaise: z.int().nonnegative(),
    profitPaise: z.int(),
    profitMarginPercent: z.number().nullable(),
    revenueGrowth: growthSchema,
  }),
]);

const evidence = z.object({
  filingIds: z.array(z.string().min(1)),
  financialYears: z.array(financialYearSchema),
});

export const summaryPointSchema = evidence.extend({ text: z.string().min(1) });

export const timelineEventSchema = z.object({
  filedOn: z.iso.date(),
  form: z.string().min(1),
  label: z.string().min(1),
  filingIds: z.array(z.string().min(1)).min(1),
  sourceRow: z.int().positive(),
  status: z.enum(["selected", "superseded", "conflicted"]),
});

export type FinancialYearResult = z.infer<typeof financialYearResultSchema>;
export type ReportedFinancialYear = Extract<FinancialYearResult, { status: "reported" }>;
export type RevenueGrowth = z.infer<typeof growthSchema>;
export type SummaryPoint = z.infer<typeof summaryPointSchema>;
export type TimelineEvent = z.infer<typeof timelineEventSchema>;
