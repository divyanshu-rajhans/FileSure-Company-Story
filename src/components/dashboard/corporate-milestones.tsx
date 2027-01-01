import type { CSSProperties } from "react";
import { formatInr } from "@/company/analytics/format";
import type { CanonicalFiling } from "@/company/preprocessing/schema";
import type { AvailableSnapshot } from "@/company/snapshot/quality-report";

const filingDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shares = new Intl.NumberFormat("en-IN");

function describe({ reported, amountsPaise }: CanonicalFiling) {
  switch (reported.form) {
    case "Incorporation":
      return { title: "Company registered", detail: reported.directors.length ? reported.directors.join(" and ") : undefined };
    case "Share allotment":
      return {
        title: amountsPaise.raised ? `${formatInr(amountsPaise.raised)} raised` : "Shares issued",
        detail: `${shares.format(reported.shares)} shares issued`,
      };
    case "Director joined":
      return { title: `${reported.name} joined`, detail: "Director appointment" };
    case "Director left":
      return { title: `${reported.name} left`, detail: "Director departure" };
    case "Loan registered":
    case "Loan repaid":
      return {
        title: reported.form === "Loan registered" ? "Loan registered" : "Repayment reported",
        detail: amountsPaise.amount === undefined ? reported.lender : `${formatInr(amountsPaise.amount)} · ${reported.lender}`,
      };
    default:
      return undefined;
  }
}

export function CorporateMilestones({ snapshot }: { snapshot: AvailableSnapshot }) {
  const selected = snapshot.filings.filter(({ status }) => status === "selected");
  const milestones = selected.flatMap((filing) => {
    const description = describe(filing);
    return description ? [{ filing, ...description }] : [];
  }).sort((a, b) => a.filing.filedOn.localeCompare(b.filing.filedOn));
  const byId = new Map(selected.map((filing) => [filing.reported.id, filing]));
  const loanFlags = snapshot.qualityFlags.filter(({ code }) => code === "loan_chronology");

  return (
    <section data-overview-reveal className="corporate-milestones min-w-0 rounded-lg border border-border bg-card p-4">
      <h2 className="text-lg font-semibold">Key corporate milestones</h2>
      {milestones.length ? (
        <ol role="list" className="milestone-timeline">
          {milestones.map(({ filing, title, detail }, index) => {
            const { filedOn, reported, sources } = filing;
            const flags = loanFlags.filter(({ filingIds }) => filingIds.includes(reported.id));
            const earlierRepayment = reported.form === "Loan registered" && flags.flatMap(({ filingIds }) => filingIds.flatMap((id) => {
              const related = byId.get(id);
              return related?.reported.form === "Loan repaid" && related.filedOn < filedOn ? [related.filedOn] : [];
            })).sort()[0];

            return (
              <li key={sources[0].row} className="milestone-event" style={{ "--milestone-delay": `${index * 170}ms` } as CSSProperties}>
                {index < milestones.length - 1 && <span className="milestone-arrow" aria-hidden="true" />}
                <time className="block text-xs font-semibold tabular-nums text-primary" dateTime={filedOn}>{filingDate.format(new Date(filedOn))}</time>
                <h3 className="mt-1 text-sm leading-snug font-semibold">{title}</h3>
                {detail && <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{detail}</p>}
                {flags.length > 0 && (
                  <p className="mx-auto mt-2 w-fit rounded-md bg-amber-50 px-2 py-1 text-xs leading-snug text-amber-950">
                    <strong className="font-semibold">Loan dates need verification.</strong>{" "}
                    {earlierRepayment ? `A repayment for the same lender and amount was filed on ${filingDate.format(new Date(earlierRepayment))}, before this registration.` : "This repayment predates a registration for the same lender and amount."} The link is unconfirmed.
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      ) : <p className="mt-2 text-sm text-muted-foreground">No confirmed corporate milestones in these filings.</p>}
    </section>
  );
}
