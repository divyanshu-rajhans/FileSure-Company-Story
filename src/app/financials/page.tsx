import { FinancialOverview } from "@/components/dashboard/financial-overview";
import { SnapshotPage } from "@/components/dashboard/snapshot-page";
import { YearComparison } from "@/components/dashboard/year-comparison";

export const metadata = { title: "Financials" };

export default function FinancialsPage() {
  return (
    <SnapshotPage render={({ financialYears, qualityFlags, filings }) => (
      <>
        <h1 className="mb-4 rounded-lg border border-primary/15 bg-primary/[0.08] px-4 py-3 text-2xl font-semibold tracking-tight text-primary">Financials</h1>
        <FinancialOverview years={financialYears} flags={qualityFlags} filings={filings} />
        <YearComparison years={financialYears} flags={qualityFlags} />
      </>
    )} />
  );
}
