import { DatasetOverview } from "@/components/dashboard/dataset-overview";
import { SnapshotPage } from "@/components/dashboard/snapshot-page";

export default function Home() {
  return <SnapshotPage render={(snapshot) => <DatasetOverview snapshot={snapshot} />} />;
}
