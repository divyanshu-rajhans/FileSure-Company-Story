import assert from "node:assert/strict";
import { test } from "node:test";
import { ingestDataset } from "../src/company/ingestion/parse";
import { fileDatasetSource } from "../src/company/ingestion/source";
import { normalizeAmountPaise, normalizeFiledDate } from "../src/company/preprocessing/normalize";
import { preprocessDataset } from "../src/company/preprocessing/preprocess";
import { canonicalFilingSchema } from "../src/company/preprocessing/schema";

const accounts = {
  id: "A1",
  form: "Accounts",
  financial_year: "2031-32",
  filed: "2032-10-11",
  unit: "lakhs",
  revenue: 2.25,
  profit: -0.125,
};

async function processRows(filings: unknown[]) {
  const dataset = await ingestDataset({
    read: async () => JSON.stringify({ company: "Another Company", filings }),
  });
  const result = preprocessDataset(dataset);
  assert.ok(result.status !== "invalid");
  return result;
}

test("normalizes both date formats and rejects invalid dates", () => {
  assert.equal(normalizeFiledDate("2032-02-29"), "2032-02-29");
  assert.equal(normalizeFiledDate("29/02/2032"), "2032-02-29");
  assert.equal(normalizeFiledDate("04/05/2031"), "2031-05-04");
  assert.equal(normalizeFiledDate("29/02/2031"), null);
  assert.equal(normalizeFiledDate("2032-11-31"), null);
  assert.equal(normalizeFiledDate("02/29/2032"), null);
});

test("converts rupees, lakhs, and crores to exact integer paise", () => {
  assert.equal(normalizeAmountPaise(0.29, "rupees"), 29);
  assert.equal(normalizeAmountPaise(-0.125, "lakhs"), -1_250_000);
  assert.equal(normalizeAmountPaise(6.38, "crores"), 6_380_000_000);
  assert.equal(normalizeAmountPaise(1e-9, "crores"), 1);
  assert.equal(normalizeAmountPaise(0, "lakhs"), 0);
  assert.equal(normalizeAmountPaise(0.001, "rupees"), null);
  assert.equal(normalizeAmountPaise(1e-10, "crores"), null);
  assert.equal(normalizeAmountPaise(100_000_000, "crores"), null);
});

test("normalizes monetary fields on non-account filings and leaves counts alone", async () => {
  const fields = { filed: "2031-01-01", financial_year: null };
  const result = await processRows([
    { ...fields, id: "inc", form: "Incorporation", directors: ["One Person"], capital_inr: 0.29 },
    { ...fields, id: "shares", form: "Share allotment", shares: 200, raised_inr: 4500 },
    { ...fields, id: "loan", form: "Loan registered", lender: "Sample", amount_inr: 2000 },
    { ...fields, id: "repay", form: "Loan repaid", lender: "Sample", amount_inr: 2000 },
    { ...fields, id: "join", form: "Director joined", name: "Another Person" },
  ]);
  assert.equal(result.status, "ready");
  const byId = new Map(result.filings.map((filing) => [filing.reported.id, filing]));
  assert.deepEqual(byId.get("inc")?.amountsPaise, { capital: 29 });
  assert.deepEqual(byId.get("shares")?.amountsPaise, { raised: 450_000 });
  assert.deepEqual(byId.get("loan")?.amountsPaise, { amount: 200_000 });
  assert.deepEqual(byId.get("repay")?.amountsPaise, { amount: 200_000 });
  assert.deepEqual(byId.get("join")?.amountsPaise, {});
  const allotment = byId.get("shares")?.reported;
  assert.equal(allotment?.form, "Share allotment");
  assert.equal(allotment.shares, 200);
  assert.equal(result.filings.length, 5);
});

test("equivalent rows collapse after normalization and retain both reported values and dates", async () => {
  const duplicate = { ...accounts, filed: "11/10/2032", unit: "rupees", revenue: 225_000, profit: -12_500 };
  const result = await processRows([accounts, duplicate]);
  assert.equal(result.rawRowCount, 2);
  assert.equal(result.filings.length, 1);
  const [filing] = result.filings;
  assert.equal(filing.filedOn, "2032-10-11");
  assert.deepEqual(filing.amountsPaise, { revenue: 22_500_000, profit: -1_250_000 });
  assert.deepEqual(filing.sources, [{ row: 1, reported: accounts }, { row: 2, reported: duplicate }]);
  assert.equal(filing.status, "selected");
});

test("disagreeing rows with one ID remain visible and conflicted", async () => {
  const result = await processRows([accounts, { ...accounts, revenue: 3 }, accounts]);
  assert.equal(result.filings.length, 2);
  assert.ok(result.filings.every(({ status }) => status === "conflicted"));
  assert.deepEqual(result.filings.map(({ sources }) => sources.map(({ row }) => row)), [[1, 3], [2]]);
  assert.ok(result.qualityFlags.some(({ code, filingIds }) =>
    code === "filing_id_conflict" && filingIds[0] === accounts.id));
});

test("selects the uniquely newest marked revision independent of row order", async () => {
  const amendment = { ...accounts, id: "A2", filed: "12/11/2032", note: "  aMeNdEd Filing  " };
  const revision = { ...accounts, id: "A3", filed: "2032-12-11", note: "Revised" };
  const annualReturn = {
    id: "R1", form: "Annual return", filed: revision.filed,
    financial_year: accounts.financial_year, shareholders: 3,
  };

  for (const rows of [[revision, annualReturn, accounts, amendment], [accounts, amendment, revision, annualReturn]]) {
    const { filings, qualityFlags } = await processRows(rows);
    assert.deepEqual(qualityFlags, []);
    assert.deepEqual(filings.map((filing) => [
      filing.reported.id, filing.status, filing.status === "superseded" ? filing.supersededBy : null,
    ]), [
      ["A1", "superseded", "A3"],
      ["A2", "superseded", "A3"],
      ["A3", "selected", null],
      ["R1", "selected", null],
    ]);
  }
});

test("leaves uncertain revisions conflicted when chronology or the revision marker is ambiguous", async () => {
  for (const second of [
    { ...accounts, id: "A2", filed: "2032-12-12" },
    { ...accounts, id: "A2", filed: "2032-12-12", note: "Not revised" },
    { ...accounts, id: "A2", note: "Revised" },
    { ...accounts, id: "A2", filed: "2032-10-01", note: "Revised" },
  ]) {
    const result = await processRows([accounts, second]);
    assert.ok(result.filings.every(({ status }) => status === "conflicted"));
    assert.equal(result.qualityFlags[0]?.code, "filing_period_conflict");
  }
});

test("preserves ingestion rejections and reports currency conversion failures", async () => {
  const result = await processRows([
    { ...accounts, id: "precision", revenue: 0.000_000_001, profit: 1e9 },
    null,
    accounts,
  ]);
  assert.equal(result.status, "partial");
  assert.equal(result.rawRowCount, 3);
  assert.deepEqual(result.rejected.map(({ row }) => row), [1, 2]);
  assert.deepEqual(result.rejected[0].issues.map(({ path }) => path), ["revenue", "profit"]);
  assert.equal(result.filings[0]?.sources[0]?.row, 3);
  assert.equal((await processRows([{ ...accounts, unit: "rupees", profit: 0.001 }])).status, "empty");
});

test("verifies the normalized and reconciled company dataset", async () => {
  const source = fileDatasetSource(new URL("../filings.json", import.meta.url));
  const input = await ingestDataset(source);
  const before = structuredClone(input);
  const result = preprocessDataset(input);
  assert.deepEqual(input, before);
  assert.equal(result.status, "ready");
  assert.equal(result.rawRowCount, 19);
  assert.equal(result.filings.length, 18);
  assert.equal(result.rejected.length, 0);
  assert.deepEqual(result.qualityFlags, []);
  assert.ok(result.filings.every((filing) => canonicalFilingSchema.safeParse(filing).success));

  const dates = result.filings.map(({ filedOn }) => filedOn);
  assert.deepEqual(dates, [...dates].sort());
  const byId = new Map(result.filings.map((filing) => [filing.reported.id, filing]));
  const duplicate = byId.get("S1081");
  assert.equal(duplicate?.filedOn, "2019-10-29");
  assert.deepEqual(duplicate?.sources.map(({ row, reported }) => [row, reported.filed]), [
    [7, "29/10/2019"], [8, "2019-10-29"],
  ]);
  assert.equal(duplicate.status, "selected");
  const original = byId.get("S1166");
  assert.equal(original?.status, "superseded");
  assert.equal(original.supersededBy, "S1171");
  assert.equal(byId.get("S1171")?.status, "selected");
  assert.deepEqual(byId.get("S1171")?.amountsPaise, { revenue: 4_129_000_000, profit: 298_000_000 });
  assert.deepEqual(byId.get("S1204")?.amountsPaise, { revenue: 6_380_000_000, profit: 540_000_000 });
  assert.deepEqual(byId.get("S1239")?.amountsPaise, { revenue: 89_100_000, profit: 7_700_000 });
  assert.deepEqual(byId.get("S1266")?.amountsPaise, { revenue: 11_246_000_000, profit: 1_023_000_000 });
  assert.equal(result.filings.filter((filing) => filing.reported.form === "Accounts" && filing.status === "selected").length, 8);
});
