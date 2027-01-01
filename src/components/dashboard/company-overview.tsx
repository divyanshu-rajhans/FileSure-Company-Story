import { formatInr } from "@/company/analytics/format";
import type { CompanySnapshot } from "@/company/snapshot/schema";
import type { ReactNode } from "react";

const filingDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function companyType(name: string): string {
  if (/\b(?:private\s+(?:limited|ltd)|pvt\.?\s+ltd)\.?\s*$/i.test(name)) return "Private Limited";
  if (/\b(?:llp|limited liability partnership)\.?\s*$/i.test(name)) return "Limited Liability Partnership";
  if (/\b(?:limited|ltd)\.?\s*$/i.test(name)) return "Limited";
  return "Unavailable";
}

function formatDate(date?: string) {
  return date ? (
    <time dateTime={date}>{filingDate.format(new Date(`${date}T00:00:00Z`))}</time>
  ) : "Unavailable";
}

export function CompanyOverview({ snapshot, companyStory, financialJourney, dataQuality }: {
  snapshot: Exclude<CompanySnapshot, { status: "invalid" }>;
  companyStory: ReactNode;
  financialJourney: ReactNode;
  dataQuality: ReactNode;
}) {
  const { company, financialYears, filings, timeline } = snapshot;
  const incorporation = timeline.find(({ form, status }) => form === "Incorporation" && status === "selected");
  const latestFiling = timeline.at(-1);
  const uniqueCount = new Set(filings.map(({ reported }) => reported.id)).size;
  const latestYear = financialYears.find(({ year }) => year === snapshot.latestReportedFinancialYear);
  const latest = latestYear?.status === "reported" ? latestYear : undefined;
  const reported = financialYears.filter(({ status }) => status === "reported").length;
  const missing = financialYears.filter(({ status }) => status === "missing").length;
  const conflicted = financialYears.length - reported - missing;
  const metrics = [
    { label: "Latest revenue", value: latest ? formatInr(latest.revenuePaise) : "Unavailable" },
    {
      label: "Profit margin",
      value: latest?.profitMarginPercent != null ? `${latest.profitMarginPercent.toFixed(2)}%` : "Unavailable",
    },
    {
      label: latest && latest.profitPaise < 0 ? "Latest loss" : "Latest profit",
      value: latest ? formatInr(Math.abs(latest.profitPaise)) : "Unavailable",
    },
  ];

  return (
    <>
      <div className="mb-2.5 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <header className="grid min-w-0 content-center rounded-2xl bg-primary px-5 py-3.5 text-primary-foreground sm:px-6">
          <p className="mb-2 text-sm font-medium text-white/80">Company profile</p>
          <h1 className="text-2xl font-semibold tracking-tight text-pretty sm:text-3xl">{company.name}</h1>
          {company.sourceNote && <p className="mt-2 max-w-2xl text-sm text-white/80">{company.sourceNote}</p>}
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/25 pt-3 md:grid-cols-4">
            <div>
              <dt className="text-xs font-medium text-white/80 sm:text-sm">Incorporation filing</dt>
              <dd className="mt-1 text-sm font-semibold sm:text-base">{formatDate(incorporation?.filedOn)}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-white/80 sm:text-sm">Latest filing</dt>
              <dd className="mt-1 text-sm font-semibold sm:text-base">{formatDate(latestFiling?.filedOn)}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-white/80 sm:text-sm">Company type</dt>
              <dd className="mt-1 text-sm font-semibold sm:text-base">{companyType(company.name)}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-white/80 sm:text-sm">Filing records</dt>
              <dd className="mt-1 text-sm font-semibold sm:text-base">{uniqueCount} unique {uniqueCount === 1 ? "record" : "records"}</dd>
            </div>
          </dl>
        </header>
        {companyStory}
      </div>

      <div className={`mb-4 grid gap-3 ${snapshot.status !== "empty" ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_1fr] lg:gap-x-4" : ""}`}>
        {snapshot.status !== "empty" && (
          <section aria-label="Key financial indicators" className="min-w-0 self-start">
            <dl className="grid grid-cols-2 gap-3">
              {metrics.map(({ label, value }) => (
                <div key={label} className="min-w-0 rounded-xl border border-border bg-card px-3 py-3 sm:px-4">
                  <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
                  <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</dd>
                  {latest && <dd className="mt-1 text-sm text-muted-foreground">FY {latest.year}</dd>}
                </div>
              ))}
              <div className="min-w-0 rounded-xl border border-border bg-card px-3 py-3 sm:px-4">
                <dt className="text-sm font-medium text-muted-foreground">Accounts coverage</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">{financialYears.length ? `${reported}/${financialYears.length} years` : "Unavailable"}</dd>
                {financialYears.length > 0 && (
                  <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${reported / financialYears.length * 100}%` }} />
                  </div>
                )}
                <p className="mt-2 text-sm text-muted-foreground">
                  {financialYears.length === 0 ? "No financial years recorded" : `${missing} financial ${missing === 1 ? "year" : "years"} missing`}
                  {conflicted > 0 && ` · ${conflicted} with filing conflicts`}
                </p>
              </div>
            </dl>
          </section>
        )}
        <div className={`grid min-w-0 ${snapshot.status !== "empty" ? "lg:row-span-2" : ""}`}>
          {financialJourney}
        </div>
        {dataQuality}
      </div>
    </>
  );
}
