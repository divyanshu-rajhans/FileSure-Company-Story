import { FinancialOverview } from "@/components/dashboard/financial-overview";
import { SnapshotPage } from "@/components/dashboard/snapshot-page";
import { YearComparison } from "@/components/dashboard/year-comparison";
import { PageHeader } from "@/components/dashboard/page-header";

export const metadata = { title: "Financials" };

export default function FinancialsPage() {
  return (
    <SnapshotPage render={({ financialYears, qualityFlags, filings }) => (
      <>
        <PageHeader title="Financials" description="Explore reported performance, trace figures to their source filings, and compare financial years." />
        <FinancialOverview years={financialYears} flags={qualityFlags} filings={filings} />
        <YearComparison years={financialYears} flags={qualityFlags} />
      </>
    )} />
  );
}
