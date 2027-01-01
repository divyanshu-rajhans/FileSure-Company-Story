import { FilingBrowser } from "@/components/dashboard/filing-browser";
import { SnapshotPage } from "@/components/dashboard/snapshot-page";

export const metadata = { title: "Filings" };

export default function FilingsPage() {
  return (
    <SnapshotPage render={(snapshot) => (
      <FilingBrowser
        view="register"
        events={snapshot.timeline}
        filings={snapshot.filings}
        rawRowCount={snapshot.rawRowCount}
        rejectedCount={snapshot.rejectedFilings.length}
        flags={snapshot.qualityFlags}
      />
    )} />
  );
}
