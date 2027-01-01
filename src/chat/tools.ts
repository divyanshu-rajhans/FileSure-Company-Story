import { z } from "zod";
import type { ChatCompletionTool } from "groq-sdk/resources/chat/completions";
import { compareFinancialYears } from "../company/analytics/compare";
import { formatInr } from "../company/analytics/format";
import { financialYearSchema } from "../company/ingestion/schemas";
import { getQualityReport, type AvailableSnapshot } from "../company/snapshot/quality-report";

const schemas = {
  company_overview: z.object({}).strict(),
  financials: z.object({ year: financialYearSchema.optional() }).strict(),
  compare_years: z.object({ baseYear: financialYearSchema, targetYear: financialYearSchema }).strict(),
  filings: z.object({ query: z.string().max(100).optional() }).strict(),
  data_quality: z.object({}).strict(),
};
const descriptions = {
  company_overview: "Company identity, latest financial year, executive summary and available years.",
  financials: "Reported financials, precomputed margin, growth availability and review flags. Optional financial year.",
  compare_years: "Deterministic revenue, profit and margin comparison of any two years. Observe withheld changes.",
  filings: "Original source filings and chronological corporate events. Query matches names, IDs, types and dates.",
  data_quality: "Handled inconsistencies, missing accounts, rejected rows and unresolved review items with references.",
};
export const chatTools: ChatCompletionTool[] = Object.entries(schemas).map(([name, schema]) => ({
  type: "function",
  function: { name, description: descriptions[name as keyof typeof schemas], parameters: z.toJSONSchema(schema) },
}));

export function runChatTool(name: string, args: string, snapshot: AvailableSnapshot): unknown {
  try {
    if (!Object.hasOwn(schemas, name)) return { error: "Unknown tool." };
    const input: unknown = JSON.parse(args);
    const valid = schemas[name as keyof typeof schemas].safeParse(input);
    if (!valid.success) return { error: "Invalid tool arguments.", issues: valid.error.issues };
    switch (name) {
      case "company_overview":
        return { company: snapshot.company, summary: snapshot.executiveSummary, latestYear: snapshot.latestReportedFinancialYear, years: snapshot.financialYears.map(({ year, status }) => ({ year, status })) };
      case "financials": {
        const { year } = schemas.financials.parse(input);
        return {
          years: snapshot.financialYears.filter((item) => !year || item.year === year).map((item) =>
            item.status === "reported" ? { ...item, revenue: formatInr(item.revenuePaise), profit: formatInr(item.profitPaise) } : item),
          flags: snapshot.qualityFlags.filter((flag) => !year || flag.financialYears.includes(year)),
        };
      }
      case "compare_years": {
        const { baseYear, targetYear } = schemas.compare_years.parse(input);
        const base = snapshot.financialYears.find(({ year }) => year === baseYear);
        const target = snapshot.financialYears.find(({ year }) => year === targetYear);
        const result = compareFinancialYears(base, target, snapshot.qualityFlags);
        return { base, target, ...result, revenueChange: result.status === "available" && result.revenueDelta !== null ? formatInr(result.revenueDelta) : null, profitChange: result.status === "available" && result.profitDelta !== null ? formatInr(result.profitDelta) : null };
      }
      case "filings": {
        const { query = "" } = schemas.filings.parse(input);
        const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
        return { filings: snapshot.filings.filter((filing) => terms.every((term) => JSON.stringify(filing).toLowerCase().includes(term))), timeline: snapshot.timeline };
      }
      case "data_quality":
        return { ...getQualityReport(snapshot), rejected: snapshot.rejectedFilings };
    }
  } catch {
    return { error: "Tool arguments must be valid JSON." };
  }
}
