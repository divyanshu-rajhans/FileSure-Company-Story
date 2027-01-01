import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ingestDataset } from "../src/company/ingestion/parse";
import { fileDatasetSource } from "../src/company/ingestion/source";
import { buildCompanySnapshot } from "../src/company/snapshot/build";
import { companySnapshotSchema, SNAPSHOT_VERSION } from "../src/company/snapshot/schema";
import { DatasetOverview } from "../src/components/dashboard/dataset-overview";
import { DatasetUnavailable } from "../src/components/dashboard/snapshot-page";
import { DataQuality } from "../src/components/dashboard/data-quality";
import { getQualityReport, type AvailableSnapshot } from "../src/company/snapshot/quality-report";

const alternateCompany = "Example Box Company";
const exampleFiling = {
  id: "example-1",
  form: "Accounts",
  filed: "31/10/2023",
  financial_year: "2022-23",
  unit: "rupees",
  revenue: 100,
  profit: -10,
};

function alternateSource(filings: unknown[]) {
  return { read: async () => JSON.stringify({ company: alternateCompany, filings }) };
}

function ingestAlternate(filings: unknown[]) {
  return ingestDataset(alternateSource(filings));
}

test("the supplied dataset passes row validation before reconciliation", async () => {
  const result = await ingestDataset(fileDatasetSource(new URL("../filings.json", import.meta.url)));
  assert.equal(result.status, "ready");
  assert.equal(result.accepted.length, 19);
});

test("an alternate dataset retains valid rows and reports rejected source rows", async () => {
  const result = await ingestAlternate([
    { ...exampleFiling, id: "bad-date", filed: "31/02/2023" },
    exampleFiling,
    null,
  ]);

  assert.equal(result.status, "partial");
  assert.equal(result.company, alternateCompany);
  assert.deepEqual(result.accepted, [{ row: 2, filing: exampleFiling }]);
  assert.deepEqual(result.rejected.map(({ row, filingId }) => [row, filingId]), [
    [1, "bad-date"],
    [3, undefined],
  ]);
});

test("empty and all-rejected datasets retain distinct diagnostics", async () => {
  const empty = await ingestAlternate([]);
  assert.equal(empty.status, "empty");
  assert.deepEqual(empty.rejected, []);
  const allRejected = await ingestAlternate([{ ...exampleFiling, unit: "unknown" }]);
  assert.equal(allRejected.status, "empty");
  assert.equal(allRejected.accepted.length, 0);
  assert.equal(allRejected.rejected[0]?.issues[0]?.path, "unit");
});

test("unreadable, malformed, and invalid dataset envelopes report an invalid state", async () => {
  const unreadable = await ingestDataset({ read: async () => { throw new Error("Unavailable"); } });
  const malformed = await ingestDataset({ read: async () => '{"company":' });
  const invalid = await ingestDataset({ read: async () => '{"company":"Example","filings":null}' });
  for (const result of [unreadable, malformed, invalid]) {
    assert.equal(result.status, "invalid");
    assert.equal(result.issues.length, 1);
  }
});

test("the overview tells a standalone story and directs rejected rows to data quality", async () => {
  const partial = await buildCompanySnapshot(alternateSource([
    exampleFiling, { ...exampleFiling, id: "rejected-id", unit: "unknown" },
  ]));
  const empty = await buildCompanySnapshot(alternateSource([]));
  const allRejected = await buildCompanySnapshot(alternateSource([null]));
  const invalid = await buildCompanySnapshot({ read: async () => "invalid JSON" });

  function render(snapshot: AvailableSnapshot) {
    return renderToStaticMarkup(createElement(DatasetOverview, { snapshot }));
  }

  assert.equal(partial.status, "partial");
  assert.equal(empty.status, "empty");
  assert.equal(allRejected.status, "empty");
  assert.equal(invalid.status, "invalid");
  const partialPage = render(partial);
  assert.match(partialPage, /Example Box Company/);
  for (const heading of ["Company profile", "Key financial indicators", "Company story", "Financial journey", "Key corporate milestones", "Data quality summary"]) {
    assert.ok(partialPage.includes(heading), heading);
  }
  assert.match(partialPage, /href="\/data-quality"/);
  assert.doesNotMatch(partialPage, /Corporate timeline|Performance analysis|Frequently asked questions/);
  const report = getQualityReport(partial);
  const qualityPage = renderToStaticMarkup(createElement(DataQuality, {
    handled: report.handled, review: report.review, rejected: partial.rejectedFilings,
  }));
  assert.match(qualityPage, /Rejected filing rows/);
  assert.match(qualityPage, /rejected-id/);
  assert.match(render(empty), /contains no filings/);
  assert.match(render(allRejected), /No filing rows passed validation/);
  assert.match(renderToStaticMarkup(createElement(DatasetUnavailable, { snapshot: invalid })), /Dataset unavailable/);
});

test("snapshot contract distinguishes empty, invalid, and populated partial results", () => {
  const empty = {
    status: "empty",
    schemaVersion: SNAPSHOT_VERSION,
    datasetFingerprint: "0".repeat(64),
    company: { name: alternateCompany },
    filings: [],
    rawRowCount: 0,
    financialYears: [],
    latestReportedFinancialYear: null,
    timeline: [],
    executiveSummary: [],
    qualityFlags: [],
    rejectedFilings: [],
  };
  const filing = {
    filedOn: "2023-10-31",
    reported: exampleFiling,
    amountsPaise: { revenue: 10000, profit: -1000 },
    sources: [{ row: 1, reported: exampleFiling }],
    status: "selected",
  };
  const partial = {
    ...empty,
    status: "partial",
    filings: [filing],
    rejectedFilings: [{ row: 2, issues: [{ path: "filed", message: "Invalid date" }] }],
  };

  assert.equal(companySnapshotSchema.safeParse(empty).success, true);
  assert.equal(companySnapshotSchema.safeParse(partial).success, true);
  assert.equal(companySnapshotSchema.safeParse({ ...partial, status: "ready" }).success, false);
  assert.equal(companySnapshotSchema.safeParse({ ...empty, filings: [filing] }).success, false);
  assert.equal(companySnapshotSchema.safeParse({
    status: "invalid",
    schemaVersion: SNAPSHOT_VERSION,
    datasetFingerprint: null,
    issues: [{ path: "", message: "Invalid JSON" }],
  }).success, true);
});
