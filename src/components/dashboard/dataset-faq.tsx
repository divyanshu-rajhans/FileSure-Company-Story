import type { getQualityReport } from "@/company/snapshot/quality-report";
import { PageHeader } from "./page-header";

export function DatasetFaq({ report }: { report: ReturnType<typeof getQualityReport> }) {
  const { currencyUnits, duplicateRows, missingYears, revisionCount, review } = report;
  const questions = [
    {
      question: "How are missing financial years handled?",
      answer: `The dashboard checks for accounts across the financial-year range observed in the filings. Missing accounts appear as gaps, with changes unavailable when a selected year has no usable figures. ${missingYears.length
        ? `Missing accounts in this dataset: ${missingYears.map((year) => `FY ${year}`).join(", ")}.`
        : "This dataset has no identified accounts gaps within its recorded financial years."}`,
    },
    {
      question: "How are duplicate filings handled?",
      answer: `Equivalent records with the same filing ID are merged after normalization, and each original row stays available in the source details. Conflicting versions stay visible for review. Equivalent duplicate rows merged in this dataset: ${duplicateRows}.`,
    },
    {
      question: "Which figures are used when accounts are revised?",
      answer: `An unambiguous latest filing marked revised or amended is used for that financial year. Superseded filings stay in the timeline. Filings superseded by an explicit revision in this dataset: ${revisionCount}.`,
    },
    {
      question: "How are inconsistent currency units handled?",
      answer: `Figures are converted to INR paise for calculation, with original figures and units preserved in the source rows. ${currencyUnits.length
        ? `Accounts in this dataset use ${currencyUnits.join(", ")}.`
        : "This dataset contains no validated accounts with currency amounts."}`,
    },
    {
      question: "Why are certain values or filings flagged for review?",
      answer: `Large differences in reported revenue, filing conflicts, gaps in coverage, and uncertain event chronology can prompt review. Reported figures stay visible. The comparison withholds affected changes, including profit changes when the reported unit needs verification. ${review.length
        ? `This dataset has ${review.length} open review ${review.length === 1 ? "item" : "items"} listed under Data quality.`
        : "This dataset has no open review items in the quality report."}`,
    },
  ];
  return (
    <section className="min-w-0">
      <PageHeader title="Frequently asked questions" description="Understand financial coverage, source records, revisions, and data quality checks." />
      <div className="divide-y divide-border rounded-lg border border-border bg-card px-4">
        {questions.map(({ question, answer }) => (
          <details key={question} className="py-4">
            <summary className="cursor-pointer font-medium">{question}</summary>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
