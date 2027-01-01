import { DataQuality } from "@/components/dashboard/data-quality";
import { SnapshotPage } from "@/components/dashboard/snapshot-page";
import { getQualityReport } from "@/company/snapshot/quality-report";

export const metadata = { title: "Data quality" };

export default function DataQualityPage() {
  return (
    <SnapshotPage render={(snapshot) => {
      const { handled, review } = getQualityReport(snapshot);
      return <DataQuality handled={handled} review={review} rejected={snapshot.rejectedFilings} filings={snapshot.filings} />;
    }} />
  );
}
