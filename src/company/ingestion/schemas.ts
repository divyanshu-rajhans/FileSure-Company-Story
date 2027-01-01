import { z } from "zod";

const nonBlank = z.string().refine((value) => value.trim().length > 0, {
  message: "Expected non-blank text",
});

export const financialYearSchema = z.string().regex(/^\d{4}-\d{2}$/).refine(
  (value) => (Number(value.slice(0, 4)) + 1) % 100 === Number(value.slice(5)),
  { message: "Expected consecutive years in YYYY-YY format" },
);

const isoDate = z.iso.date();
export const filedDateSchema = z.union([
  isoDate,
  z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/).refine((value) => {
    const [day, month, year] = value.split("/");
    return isoDate.safeParse(`${year}-${month}-${day}`).success;
  }, { message: "Expected a valid date in DD/MM/YYYY format" }),
]);

const filing = z.object({
  id: nonBlank,
  filed: filedDateSchema,
  note: nonBlank.optional(),
});
const event = filing.extend({ financial_year: z.null() });
const reporting = filing.extend({ financial_year: financialYearSchema });
const directorChange = event.extend({ name: nonBlank });
const loan = event.extend({ lender: nonBlank, amount_inr: z.number().nonnegative() });

export const rawFilingSchema = z.discriminatedUnion("form", [
  event.extend({
    form: z.literal("Incorporation"),
    directors: z.array(nonBlank),
    capital_inr: z.number().nonnegative(),
  }),
  reporting.extend({
    form: z.literal("Accounts"),
    unit: z.enum(["rupees", "lakhs", "crores"]),
    revenue: z.number().nonnegative(),
    profit: z.number(),
  }),
  reporting.extend({ form: z.literal("Annual return"), shareholders: z.int().nonnegative() }),
  event.extend({
    form: z.literal("Share allotment"),
    shares: z.int().nonnegative(),
    raised_inr: z.number().nonnegative(),
  }),
  directorChange.extend({ form: z.literal("Director joined") }),
  directorChange.extend({ form: z.literal("Director left") }),
  loan.extend({ form: z.literal("Loan registered") }),
  loan.extend({ form: z.literal("Loan repaid") }),
]);

export const datasetEnvelopeSchema = z.object({
  company: nonBlank,
  note: nonBlank.optional(),
  filings: z.array(z.unknown()),
});

export type RawFiling = z.infer<typeof rawFilingSchema>;
export type DatasetEnvelope = z.infer<typeof datasetEnvelopeSchema>;
