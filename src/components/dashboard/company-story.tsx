import Link from "next/link";
import { formatInr } from "@/company/analytics/format";
import { getProfitTurningPoints } from "@/company/analytics/overview";
import type { AvailableSnapshot } from "@/company/snapshot/quality-report";

const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

function result(profitPaise: number) {
  if (profitPaise === 0) return "no profit or loss";
  return `${profitPaise < 0 ? "a loss of" : "a profit of"} ${formatInr(Math.abs(profitPaise))}`;
}

export function CompanyStory({ snapshot, reviewYears }: { snapshot: AvailableSnapshot; reviewYears: ReadonlySet<string> }) {
  const selected = snapshot.filings.filter(({ status }) => status === "selected").sort((a, b) => a.filedOn.localeCompare(b.filedOn));
  const incorporation = selected.find(({ reported }) => reported.form === "Incorporation");
  const funding = selected.findLast(({ reported, amountsPaise }) => reported.form === "Share allotment" && amountsPaise.raised !== undefined);
  const directors = selected.flatMap(({ filedOn, reported }) =>
    reported.form === "Director joined" || reported.form === "Director left" ? [{ filedOn, name: reported.name, joined: reported.form === "Director joined" }] : [],
  );
  const leadership = directors.at(-1);
  const latestLeadership = leadership && directors.filter(({ filedOn }) => filedOn === leadership.filedOn);
  const accounts = snapshot.financialYears.flatMap((year) => year.status === "reported" ? [year] : []);
  const { latest, setback, recovery } = getProfitTurningPoints(accounts, reviewYears);
  const missing = snapshot.financialYears.filter(({ status }) => status === "missing");
  const conflicts = snapshot.financialYears.filter(({ status }) => status === "conflicted");
  const warning = [
    missing.length ? (missing.length > 2 ? `${missing.length} years of accounts are missing.` : `Accounts are missing for FY ${missing.map(({ year }) => year).join(" and FY ")}.`) : "",
    conflicts.length ? `${conflicts.length} ${conflicts.length === 1 ? "year has" : "years have"} conflicting accounts.` : "",
    reviewYears.size ? "Amber marks unusual figures that need verification." : "",
  ].filter(Boolean).join(" ");

  return (
    <section aria-labelledby="company-story-title" className="grid min-w-0 content-center gap-1.5 rounded-lg border border-border bg-card px-4 py-3 text-sm leading-snug text-gray-700 [&_strong]:font-semibold">
      <h2 id="company-story-title" className="text-lg font-semibold text-foreground">Company story</h2>
      {(incorporation || funding || leadership) && (
        <p data-overview-reveal>
          {incorporation && <>Registered in {month.format(new Date(incorporation.filedOn))}. </>}
          {funding?.amountsPaise.raised !== undefined && <>The company <strong className="text-foreground">raised {formatInr(funding.amountsPaise.raised)}</strong> in {month.format(new Date(funding.filedOn))}. </>}
          {leadership && latestLeadership && <>In {month.format(new Date(leadership.filedOn))}, {latestLeadership.map(({ name, joined }) => `${name} ${joined ? "joined" : "left"}`).join(" and ")} as {latestLeadership.length === 1 ? "a director" : "directors"}. </>}
        </p>
      )}
      {latest && (
        <p data-overview-reveal>
          {setback && setback !== latest && <>A <strong className="text-foreground">{formatInr(Math.abs(setback.profitPaise))} loss</strong> in FY {setback.year}{recovery ? <> was followed by a <strong className="text-foreground">return to profit</strong> in FY {recovery.year}.</> : " marked a setback."} </>}
          FY {latest.year} reported <strong className="text-foreground">{formatInr(latest.revenuePaise)} in revenue</strong> and <strong className="text-foreground">{result(latest.profitPaise)}</strong>.
          {reviewYears.has(latest.year) && " These figures require verification."}
        </p>
      )}
      {!latest && (
        <p>{snapshot.status === "empty" ? (snapshot.rejectedFilings.length ? "No filing rows passed validation." : "This dataset contains no filings.") : "No usable accounts are available for a financial summary."}</p>
      )}
      {warning && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-950">
          <strong>Data warning</strong>{" · "}{warning}{" "}
          <Link href="/data-quality" className="font-medium underline underline-offset-2">Details</Link>
        </p>
      )}
    </section>
  );
}
