import assert from "node:assert/strict";
import { test } from "node:test";
import { compareFinancialYears } from "../src/company/analytics/compare";
import type { ReportedFinancialYear } from "../src/company/analytics/schema";
import { fileDatasetSource } from "../src/company/ingestion/source";
import { buildCompanySnapshot } from "../src/company/snapshot/build";
import { getQualityReport } from "../src/company/snapshot/quality-report";
import { getTimelineEntries, groupTimeline } from "../src/company/snapshot/timeline-view";

const tarangini = buildCompanySnapshot(fileDatasetSource(new URL("../filings.json", import.meta.url)));

function reported(year: string, revenuePaise: number, profitPaise: number): ReportedFinancialYear {
  return {
    year,
    status: "reported",
    filingId: year,
    revenuePaise,
    profitPaise,
    profitMarginPercent: revenuePaise ? profitPaise / revenuePaise * 100 : null,
    revenueGrowth: { status: "unavailable", reason: "no_prior_year" },
  };
}

test("compares nonconsecutive and reversed years without relying on year-over-year growth", () => {
  const base = reported("2030-31", 100, -10);
  const target = reported("2034-35", 200, 30);
  const forward = compareFinancialYears(base, target, []);
  assert.equal(forward.status, "available");
  assert.equal(forward.revenueDelta, 100);
  assert.equal(forward.revenuePercent, 100);
  assert.equal(forward.profitDelta, 40);
  assert.equal(forward.profitPercent, null);
  assert.equal(forward.marginPoints, 25);
  const reverse = compareFinancialYears(target, base, []);
  assert.equal(reverse.status, "available");
  assert.equal(reverse.revenuePercent, -50);
  assert.equal(reverse.profitDelta, -40);
  assert.equal(reverse.marginPoints, -25);
  assert.equal(compareFinancialYears(base, base, []).status, "unavailable");
});

test("comparison handles zero baseline, missing years, and conflicting filings", () => {
  const base = reported("2030-31", 0, 0);
  const target = reported("2034-35", 200, 30);
  const comparison = compareFinancialYears(base, target, []);
  assert.equal(comparison.status, "available");
  assert.equal(comparison.revenueDelta, 200);
  assert.equal(comparison.revenuePercent, null);
  assert.equal(comparison.marginPoints, null);
  assert.equal(compareFinancialYears({ year: "2031-32", status: "missing" }, target, []).status, "unavailable");
  assert.equal(compareFinancialYears({ year: "2031-32", status: "conflicted", filingIds: ["X"] }, target, []).status, "unavailable");
});

test("reviewed values remain reported while related comparison changes are withheld", async () => {
  const snapshot = await tarangini;
  assert.equal(snapshot.status, "ready");
  const get = (year: string) => snapshot.financialYears.find((item) => item.year === year);
  const flagged = compareFinancialYears(get("2023-24"), get("2024-25"), snapshot.qualityFlags);
  assert.equal(flagged.status, "available");
  assert.equal(flagged.revenueDelta, null);
  assert.equal(flagged.revenuePercent, null);
  assert.equal(flagged.marginPoints, null);
  assert.equal(flagged.profitDelta, null);
  assert.equal(flagged.reviews[0].filingIds[0], "S1239");
  assert.equal(compareFinancialYears(get("2020-21"), get("2023-24"), snapshot.qualityFlags).reviews.length, 1);
  const step = compareFinancialYears(get("2017-18"), get("2016-17"), snapshot.qualityFlags);
  assert.equal(step.status, "available");
  assert.equal(step.revenueDelta, null);
  const unflagged = compareFinancialYears(get("2022-23"), get("2024-25"), snapshot.qualityFlags);
  assert.equal(unflagged.status, "available");
  assert.equal(unflagged.revenueDelta, 4_866_000_000);
});

test("quality report derives its handled operations and unresolved references from the snapshot", async () => {
  const snapshot = await tarangini;
  assert.equal(snapshot.status, "ready");
  const report = getQualityReport(snapshot);
  assert.equal(report.duplicateRows, 1);
  assert.equal(report.revisionCount, 1);
  assert.deepEqual(report.missingYears, ["2020-21"]);
  assert.deepEqual(report.currencyUnits, ["rupees", "lakhs", "crores"]);
  assert.deepEqual(report.handled.find(({ title }) => title === "Date normalization")?.references, [
    { id: "S1081", row: 7, detail: "29/10/2019 → 2019-10-29" },
  ]);
  assert.deepEqual(report.handled.find(({ title }) => title === "Duplicate filings")?.references.map(({ row }) => row), [7, 8]);
  assert.deepEqual(report.handled.find(({ title }) => title.includes("2021-22"))?.references.map(({ id }) => id), ["S1166", "S1171"]);
  assert.ok(report.review.some(({ references }) => references.some(({ id }) => id === "S1190")));
});

test("timeline groups by calendar filing year and combines search with both filters", async () => {
  const snapshot = await tarangini;
  assert.equal(snapshot.status, "ready");
  const entries = getTimelineEntries(snapshot.timeline, snapshot.filings);
  const groups = groupTimeline(entries, { form: "", year: "", query: "" });
  assert.deepEqual(groups.map(([year]) => year), [...new Set(entries.map(({ year }) => year))]);
  assert.equal(groups.flatMap(([, filings]) => filings).length, 18);
  const matching = groupTimeline(entries, { form: "Accounts", year: "2019", query: "s1081 29/10/2019" });
  assert.equal(matching.length, 1);
  assert.equal(matching[0][0], "2019");
  assert.deepEqual(matching[0][1][0].filing.sources.map(({ row }) => row), [7, 8]);
  assert.deepEqual(groupTimeline(entries, { form: "Accounts", year: "2018", query: "S1081" }), []);
  const director = groupTimeline(entries, { form: "", year: "", query: "FARAH" });
  assert.equal(director[0][1][0].event.filingIds[0], "S1131");
});
