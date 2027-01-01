import type { CanonicalFiling } from "../preprocessing/schema";
import { formatInr } from "./format";
import type { TimelineEvent } from "./schema";

function eventLabel({ reported, amountsPaise }: CanonicalFiling): string {
  switch (reported.form) {
    case "Incorporation":
      return "Incorporation filed";
    case "Accounts":
      return `Accounts filed for FY ${reported.financial_year}`;
    case "Annual return":
      return `FY ${reported.financial_year} annual return reported ${reported.shareholders} shareholders`;
    case "Share allotment":
      return amountsPaise.raised === undefined
        ? "Share allotment filed"
        : `Share allotment reported ${formatInr(amountsPaise.raised)} raised`;
    case "Director joined":
      return `Director appointment reported for ${reported.name}`;
    case "Director left":
      return `Director departure reported for ${reported.name}`;
    case "Loan registered":
    case "Loan repaid": {
      const action = reported.form === "Loan registered" ? "Loan registration" : "Loan repayment";
      const amount = amountsPaise.amount === undefined ? "" : ` of ${formatInr(amountsPaise.amount)}`;
      return `${action}${amount} reported for ${reported.lender}`;
    }
  }
}

export function buildTimeline(filings: CanonicalFiling[]): TimelineEvent[] {
  return filings.map((filing) => ({
    filedOn: filing.filedOn,
    form: filing.reported.form,
    label: eventLabel(filing),
    filingIds: [filing.reported.id],
    sourceRow: filing.sources[0].row,
    status: filing.status,
  })).sort((a, b) => a.filedOn.localeCompare(b.filedOn));
}
