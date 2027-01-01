import type { FinancialYearResult } from "./schema";
import type { QualityFlag } from "../preprocessing/schema";

export function compareFinancialYears(
  base: FinancialYearResult | undefined,
  target: FinancialYearResult | undefined,
  flags: QualityFlag[],
) {
  const reviews = flags.filter(({ code, financialYears }) =>
    (code === "revenue_outlier" && (financialYears.includes(base?.year ?? "") || financialYears.includes(target?.year ?? "")))
    || (code === "revenue_step_change" && base?.year !== target?.year
      && financialYears.includes(base?.year ?? "") && financialYears.includes(target?.year ?? "")),
  );
  if (base?.status !== "reported" || target?.status !== "reported" || base.year === target.year) {
    return { status: "unavailable", reviews } as const;
  }

  const profitDelta = target.profitPaise - base.profitPaise;
  const revenueDelta = target.revenuePaise - base.revenuePaise;
  // An isolated anomaly calls the filing's shared revenue and profit unit into question.
  const profitNeedsReview = reviews.some(({ code }) => code === "revenue_outlier");
  const usableProfitDelta = !profitNeedsReview && Number.isSafeInteger(profitDelta);
  return {
    status: "available",
    reviews,
    revenueDelta: reviews.length ? null : revenueDelta,
    revenuePercent: reviews.length || base.revenuePaise === 0 ? null : revenueDelta / base.revenuePaise * 100,
    profitDelta: usableProfitDelta ? profitDelta : null,
    profitPercent: usableProfitDelta && base.profitPaise > 0 ? profitDelta / base.profitPaise * 100 : null,
    marginPoints: reviews.length || target.profitMarginPercent === null || base.profitMarginPercent === null
      ? null
      : target.profitMarginPercent - base.profitMarginPercent,
  } as const;
}
