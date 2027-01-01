import { z } from "zod";
import { financialYearSchema, rawFilingSchema } from "../ingestion/schemas";

export const normalizedAmountsSchema = z.strictObject({
  revenue: z.int().nonnegative().optional(),
  profit: z.int().optional(),
  capital: z.int().nonnegative().optional(),
  raised: z.int().nonnegative().optional(),
  amount: z.int().nonnegative().optional(),
});

const normalizedFilingSchema = z.object({
  filedOn: z.iso.date(),
  reported: rawFilingSchema,
  amountsPaise: normalizedAmountsSchema,
  sources: z.array(z.object({ row: z.int().positive(), reported: rawFilingSchema })).min(1),
});

export const canonicalFilingSchema = z.discriminatedUnion("status", [
  normalizedFilingSchema.extend({ status: z.literal("selected") }),
  normalizedFilingSchema.extend({
    status: z.literal("superseded"),
    supersededBy: z.string().min(1),
  }),
  normalizedFilingSchema.extend({ status: z.literal("conflicted") }),
]);

export const qualityFlagSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  filingIds: z.array(z.string().min(1)),
  financialYears: z.array(financialYearSchema),
});

export type NormalizedFiling = z.infer<typeof normalizedFilingSchema>;
export type CanonicalFiling = z.infer<typeof canonicalFilingSchema>;
export type QualityFlag = z.infer<typeof qualityFlagSchema>;
