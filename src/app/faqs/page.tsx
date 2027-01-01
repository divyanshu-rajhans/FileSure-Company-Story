import { DatasetFaq } from "@/components/dashboard/dataset-faq";
import { SnapshotPage } from "@/components/dashboard/snapshot-page";
import { getQualityReport } from "@/company/snapshot/quality-report";

export const metadata = { title: "FAQs" };

export default function FaqsPage() {
  return <SnapshotPage render={(snapshot) => <DatasetFaq report={getQualityReport(snapshot)} />} />;
}
