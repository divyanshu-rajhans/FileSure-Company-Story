import { FilingBrowser } from "@/components/dashboard/filing-browser";
import { SnapshotPage } from "@/components/dashboard/snapshot-page";

export const metadata = { title: "Corporate timeline" };

export default function TimelinePage() {
  return (
    <SnapshotPage render={(snapshot) => (
      <FilingBrowser
        view="timeline"
        events={snapshot.timeline}
        filings={snapshot.filings}
        rawRowCount={snapshot.rawRowCount}
        rejectedCount={snapshot.rejectedFilings.length}
        flags={snapshot.qualityFlags}
      />
    )} />
  );
}
