import { filedDateSchema, type RawFiling } from "../ingestion/schemas";
import type { ValidationIssue } from "../ingestion/parse";
import type { NormalizedFiling } from "./schema";

type MoneyUnit = Extract<RawFiling, { form: "Accounts" }>["unit"];

const paiseShift: Record<MoneyUnit, number> = { rupees: 2, lakhs: 7, crores: 9 };

export function normalizeFiledDate(value: string): string | null {
  if (!filedDateSchema.safeParse(value).success) return null;
  if (!value.includes("/")) return value;

  const [day, month, year] = value.split("/");
  return `${year}-${month}-${day}`;
}

export function normalizeAmountPaise(value: number, unit: MoneyUnit): number | null {
  if (!Number.isFinite(value)) return null;
  if (value === 0) return 0;

  // Shift the decimal representation so binary multiplication cannot introduce rounding.
  const [mantissa, exponent = "0"] = Math.abs(value).toString().split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  const digits = whole + fraction;
  const shift = Number(exponent) + paiseShift[unit] - fraction.length;

  if (shift < 0 && /[1-9]/.test(digits.slice(shift))) return null;

  const paise = Number(shift < 0 ? digits.slice(0, shift) : digits + "0".repeat(shift));
  return Number.isSafeInteger(paise) ? Math.sign(value) * paise : null;
}

export function normalizeFiling(row: number, reported: RawFiling):
  | { filing: NormalizedFiling }
  | { issues: ValidationIssue[] } {
  const filedOn = normalizeFiledDate(reported.filed);
  if (!filedOn) {
    return { issues: [{ path: "filed", message: "Expected a supported calendar date." }] };
  }

  const amountsPaise: NormalizedFiling["amountsPaise"] = {};
  const issues: ValidationIssue[] = [];

  function setAmount(
    field: keyof typeof amountsPaise,
    sourceField: string,
    value: number,
    unit: MoneyUnit = "rupees",
  ) {
    const paise = normalizeAmountPaise(value, unit);
    if (paise === null) {
      issues.push({ path: sourceField, message: "Amount must convert to a safe, whole number of paise." });
    } else {
      amountsPaise[field] = paise;
    }
  }

  switch (reported.form) {
    case "Accounts":
      setAmount("revenue", "revenue", reported.revenue, reported.unit);
      setAmount("profit", "profit", reported.profit, reported.unit);
      break;
    case "Incorporation":
      setAmount("capital", "capital_inr", reported.capital_inr);
      break;
    case "Share allotment":
      setAmount("raised", "raised_inr", reported.raised_inr);
      break;
    case "Loan registered":
    case "Loan repaid":
      setAmount("amount", "amount_inr", reported.amount_inr);
      break;
  }

  if (issues.length > 0) return { issues };
  return { filing: { filedOn, reported, amountsPaise, sources: [{ row, reported }] } };
}
