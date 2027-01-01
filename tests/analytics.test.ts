import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { fileDatasetSource } from "../src/company/ingestion/source";
import { buildCompanySnapshot } from "../src/company/snapshot/build";
import { SNAPSHOT_VERSION } from "../src/company/snapshot/schema";

function accounts(start: number, revenue: number, profit = revenue / 10, id = `A-${start}`) {
  const end = start + 1;
  return {
    id,
    form: "Accounts",
    financial_year: `${start}-${String(end % 100).padStart(2, "0")}`,
    filed: `${end}-10-15`,
    unit: "rupees",
    revenue,
    profit,
  };
}

async function snapshotFrom(filings: unknown[]) {
  const contents = JSON.stringify({ company: "Alternate Company", filings });
  const snapshot = await buildCompanySnapshot({ read: async () => contents });
  assert.ok(snapshot.status !== "invalid");
  return snapshot;
}

test("fills interior and annual-return boundary gaps, handles century rollover, and keeps conflicts distinct", async () => {
  const snapshot = await snapshotFrom([
    accounts(2102, 150, 0),
    { id: "R-2098", form: "Annual return", financial_year: "2098-99", filed: "2099-11-01", shareholders: 2 },
    accounts(2099, 100, -10),
    accounts(2101, 140, 0),
    accounts(2101, 120, 0, "other-account"),
  ]);
  assert.deepEqual(snapshot.financialYears.map(({ year, status }) => [year, status]), [
    ["2098-99", "missing"], ["2099-00", "reported"], ["2100-01", "missing"],
    ["2101-02", "conflicted"], ["2102-03", "reported"],
  ]);
  const first = snapshot.financialYears[1];
  const last = snapshot.financialYears[4];
  assert.equal(first.status, "reported");
  assert.equal(first.profitMarginPercent, -10);
  assert.deepEqual(first.revenueGrowth, { status: "unavailable", reason: "missing_prior_accounts" });
  assert.equal(last.status, "reported");
  assert.deepEqual(last.revenueGrowth, { status: "unavailable", reason: "conflicted_prior_accounts" });
});

test("calculates margin and consecutive growth with a zero-baseline guard", async () => {
  const snapshot = await snapshotFrom([accounts(2030, 0, -10), accounts(2031, 100, -20), accounts(2032, 125, 50)]);
  const [zero, recovery, growth] = snapshot.financialYears;
  assert.equal(zero.status, "reported");
  assert.equal(zero.profitMarginPercent, null);
  assert.equal(recovery.status, "reported");
  assert.deepEqual(recovery.revenueGrowth, { status: "unavailable", reason: "zero_baseline" });
  assert.equal(growth.status, "reported");
  assert.equal(growth.profitMarginPercent, 40);
  assert.deepEqual(growth.revenueGrowth, { status: "available", percent: 25 });
});

test("flags both sides of isolated spikes and troughs and skips comparisons across gaps", async () => {
  for (const center of [30, 300]) {
    const snapshot = await snapshotFrom([
      accounts(2030, 100), accounts(2031, center), accounts(2032, 100), accounts(2034, 1),
    ]);
    assert.deepEqual(snapshot.qualityFlags.map(({ code, financialYears }) => [code, financialYears]), [
      ["revenue_outlier", ["2031-32"]],
    ]);
    const [, middle, after, , later] = snapshot.financialYears;
    assert.equal(middle.status, "reported");
    assert.equal(middle.revenuePaise, center * 100);
    assert.equal(after.status, "reported");
    assert.deepEqual(middle.revenueGrowth, { status: "unavailable", reason: "anomaly" });
    assert.deepEqual(after.revenueGrowth, { status: "unavailable", reason: "anomaly" });
    assert.equal(later.status, "reported");
    assert.deepEqual(later.revenueGrowth, { status: "unavailable", reason: "missing_prior_accounts" });
  }
});

test("flags a sustained threefold step without suppressing later normal growth", async () => {
  const snapshot = await snapshotFrom([accounts(2030, 100), accounts(2031, 300), accounts(2032, 330)]);
  assert.deepEqual(snapshot.qualityFlags.map(({ code }) => code), ["revenue_step_change"]);
  const [, step, later] = snapshot.financialYears;
  assert.equal(step.status, "reported");
  assert.deepEqual(step.revenueGrowth, { status: "unavailable", reason: "anomaly" });
  assert.equal(later.status, "reported");
  assert.deepEqual(later.revenueGrowth, { status: "available", percent: 10 });
});

test("flags uncertain loan chronology only when the lender and amount match a later registration", async () => {
  const repayment = { id: "P", form: "Loan repaid", lender: " Example  Bank ", amount_inr: 100, filed: "2031-01-01", financial_year: null };
  const registration = { ...repayment, id: "R", form: "Loan registered", lender: "example bank", filed: "2032-01-01" };
  const snapshot = await snapshotFrom([registration, repayment, { ...registration, id: "other-amount", amount_inr: 90 }]);
  assert.deepEqual(snapshot.qualityFlags.map(({ code, filingIds }) => [code, filingIds]), [
    ["loan_chronology", ["P", "R"]],
  ]);
  assert.deepEqual(snapshot.timeline.map(({ filingIds }) => filingIds[0]), ["P", "R", "other-amount"]);

  const plausible = await snapshotFrom([registration, repayment, { ...registration, id: "earlier", filed: "2030-01-01" }]);
  assert.deepEqual(plausible.qualityFlags, []);
});

test("builds the expected Tarangini snapshot with traceable summary and timeline", async () => {
  const source = fileDatasetSource(new URL("../filings.json", import.meta.url));
  const snapshot = await buildCompanySnapshot(source);
  assert.equal(snapshot.status, "ready");
  assert.equal(snapshot.schemaVersion, SNAPSHOT_VERSION);
  assert.equal(snapshot.datasetFingerprint, createHash("sha256").update(await source.read()).digest("hex"));
  assert.deepEqual(await buildCompanySnapshot(source), snapshot);
  assert.equal(snapshot.rawRowCount, 19);
  assert.equal(snapshot.financialYears.length, 9);
  assert.deepEqual(snapshot.financialYears.filter(({ status }) => status === "missing"), [
    { year: "2020-21", status: "missing" },
  ]);
  assert.equal(snapshot.latestReportedFinancialYear, "2024-25");
  const latest = snapshot.financialYears.at(-1);
  assert.equal(latest?.status, "reported");
  assert.equal(latest.revenuePaise, 11_246_000_000);
  assert.equal(latest.profitPaise, 1_023_000_000);
  assert.equal(latest.profitMarginPercent?.toFixed(1), "9.1");
  assert.deepEqual(latest.revenueGrowth, { status: "unavailable", reason: "anomaly" });
  assert.ok(snapshot.financialYears.some((year) => year.status === "reported" && year.year === "2021-22" && year.filingId === "S1171"));
  assert.ok(snapshot.qualityFlags.some(({ code, filingIds }) => code === "revenue_outlier" && filingIds[0] === "S1239"));
  assert.ok(snapshot.qualityFlags.some(({ code, filingIds }) => code === "loan_chronology" && filingIds.join() === "S1190,S1102"));
  assert.equal(snapshot.timeline.length, 18);
  assert.equal(snapshot.timeline[0].filedOn, "2016-07-11");
  assert.equal(snapshot.timeline.at(-1)?.filedOn, "2025-10-30");
  assert.equal(snapshot.timeline.find(({ filingIds }) => filingIds.includes("S1166"))?.status, "superseded");
  assert.match(snapshot.executiveSummary[0].text, /₹11\.25 crore.*₹1\.02 crore.*9\.1%/);
  assert.ok(snapshot.executiveSummary.some(({ filingIds }) => filingIds.includes("S1077")));
  assert.ok(snapshot.executiveSummary.some(({ filingIds }) => filingIds.includes("S1130") && filingIds.includes("S1131")));
  assert.ok(snapshot.executiveSummary.some(({ text }) => text.includes("2020-21")));
  assert.ok(snapshot.executiveSummary.some(({ text }) => text.includes("2023-24")));
});
