"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { TimelineEvent } from "@/company/analytics/schema";
import type { CanonicalFiling, QualityFlag } from "@/company/preprocessing/schema";
import { getTimelineEntries, groupTimeline, type TimelineEntry } from "@/company/snapshot/timeline-view";
import { PageHeader } from "./page-header";

const fieldLabels: Record<string, string> = {
  filed: "Filed as",
  financial_year: "Financial year",
  unit: "Reported unit",
  profit: "Reported profit / loss",
  revenue: "Reported revenue",
  capital_inr: "Capital (INR)",
  raised_inr: "Raised (INR)",
  amount_inr: "Amount (INR)",
};

const filingDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

function formatDate(date: string) {
  return filingDate.format(new Date(`${date}T00:00:00Z`));
}

function FilingItem({ entry: { event, filing }, related, timeline, highlight = false }: { entry: TimelineEntry; related: CanonicalFiling[]; timeline: boolean; highlight?: boolean }) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <li id={`filing-${event.sourceRow}`} className={`${highlight ? "filing-highlight" : ""} ${timeline
      ? "relative min-w-0 border-l border-border pb-7 pl-6 last:pb-0 sm:pl-8"
      : `grid min-w-0 gap-2 px-4 py-5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6 sm:px-6 lg:px-8 ${filing.status === "conflicted" ? "bg-amber-50/50" : ""}`}`}>
      {timeline && <span aria-hidden="true" className="absolute top-1.5 -left-[6px] size-[11px] rounded-full border-2 border-card bg-primary ring-1 ring-primary/25" />}
      {!timeline && <time dateTime={event.filedOn} className="pt-0.5 text-sm font-medium tabular-nums text-muted-foreground sm:text-base">{formatDate(event.filedOn)}</time>}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className="text-base leading-relaxed font-semibold [overflow-wrap:anywhere] lg:text-lg">{event.label}</p>
          <span className="rounded-md bg-muted px-2.5 py-1 text-sm font-medium text-muted-foreground">{event.form}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {timeline && <><time dateTime={event.filedOn} className="tabular-nums">{formatDate(event.filedOn)}</time>
          <span aria-hidden="true">·</span>
          </>}
          <Link href={`${timeline ? "/filings" : "/timeline"}#filing-${event.sourceRow}`} className="font-medium text-primary underline underline-offset-2 [overflow-wrap:anywhere]">{filing.reported.id} · {timeline ? "View filing" : "View on timeline"}</Link>
        </div>
        {filing.status === "superseded" && <p className="mt-1 text-sm text-muted-foreground">Superseded by {filing.supersededBy}</p>}
        {filing.status === "conflicted" && <p className="mt-1 text-sm text-muted-foreground">Conflicting filing details</p>}
        {related.length > 0 && (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            Related filings
            {related.map((other) => (
              <Link key={other.sources[0].row} href={`#filing-${other.sources[0].row}`} title={other.reported.form} className="rounded border border-primary/20 bg-primary/[0.06] px-2.5 py-1 font-medium text-primary hover:bg-primary/15">
                {other.reported.id}<span className="sr-only"> · {other.reported.form}</span>
              </Link>
            ))}
          </p>
        )}
        <details className="mt-2 text-sm text-muted-foreground" onToggle={(event) => setDetailsOpen(event.currentTarget.open)}>
          <summary className="w-fit cursor-pointer rounded py-1 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">Original filing {filing.sources.length === 1 ? "details" : "details and source rows"}</summary>
          {detailsOpen && <ul className="mt-2 grid gap-2">
            {filing.sources.map(({ row, reported: { id, form, ...fields } }) => (
              <li key={row} className="rounded-lg bg-muted p-3 [overflow-wrap:anywhere]">
                <p className="font-medium text-foreground">Source row {row} · {id} · {form}</p>
                <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
                  {Object.entries(fields).flatMap(([field, value]) => value === null ? [] : [
                    <div key={field}>
                      <dt className="inline capitalize">{fieldLabels[field] ?? field} </dt>
                      <dd className="inline font-medium text-foreground">{Array.isArray(value) ? value.join(", ") : value}</dd>
                    </div>,
                  ])}
                </dl>
              </li>
            ))}
          </ul>}
        </details>
      </div>
    </li>
  );
}

export function FilingBrowser({ view, events, filings, rawRowCount, rejectedCount, flags = [] }: {
  view: "timeline" | "register";
  events: TimelineEvent[];
  filings: CanonicalFiling[];
  rawRowCount: number;
  rejectedCount: number;
  flags?: QualityFlag[];
}) {
  const [query, setQuery] = useState("");
  const [form, setForm] = useState("");
  const [year, setYear] = useState("");
  const [source, setSource] = useState("");
  const [highlightedSource, setHighlightedSource] = useState("");
  useEffect(() => {
    function locate(id: string) {
      if (!/^filing-\d+$/.test(id)) return;
      setQuery("");
      setForm("");
      setYear("");
      setSource(id);
    }
    function hashChanged() { locate(window.location.hash.slice(1)); }
    function sourceClicked(event: Event) { locate((event as CustomEvent<string>).detail); }
    hashChanged();
    window.addEventListener("hashchange", hashChanged);
    window.addEventListener("company-filing-source", sourceClicked);
    return () => {
      window.removeEventListener("hashchange", hashChanged);
      window.removeEventListener("company-filing-source", sourceClicked);
    };
  }, []);
  useEffect(() => {
    if (!source) return;
    const element = document.getElementById(source);
    const details = element?.querySelector("details");
    if (details) details.open = true;
    element?.scrollIntoView({ block: "start" });
    if (element) {
      setHighlightedSource(source);
      const timeout = window.setTimeout(() => setHighlightedSource(""), 1000);
      return () => window.clearTimeout(timeout);
    }
    setSource("");
  }, [source]);
  const entries = useMemo(() => getTimelineEntries(events, filings), [events, filings]);
  const relatedFilings = useMemo(() => new Map(filings.map((filing) => {
    const relatedIds = new Set(flags.filter(({ filingIds }) => filingIds.includes(filing.reported.id)).flatMap(({ filingIds }) => filingIds));
    return [filing.sources[0].row, filings.filter((other) => other !== filing && (
      (filing.reported.financial_year !== null && filing.reported.financial_year === other.reported.financial_year) ||
      relatedIds.has(other.reported.id) ||
      (filing.status === "superseded" && filing.supersededBy === other.reported.id) ||
      (other.status === "superseded" && other.supersededBy === filing.reported.id)
    ))];
  })), [filings, flags]);
  const forms = [...new Set(events.map((event) => event.form))].sort();
  const years = [...new Set(entries.map((entry) => entry.year))];
  const groups = groupTimeline(entries, { form, year, query });
  const matching = groups.flatMap(([, group]) => group);
  const matchCount = matching.length;
  const filtered = Boolean(query.trim() || form || year);

  return (
    <section className="min-w-0">
      <PageHeader
        title={view === "timeline" ? "Corporate timeline" : "Filings"}
        description={`${filings.length} filing records · ${rawRowCount} source rows · ${rejectedCount} rejected`}
      />
      {events.length === 0 ? (
        <p className="mt-5">{rejectedCount ? "No filing rows passed validation." : "This dataset contains no filings."}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-border bg-card p-4 sm:p-6 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end [&_input]:min-h-12 [&_input]:text-base [&_select]:min-h-12 [&_select]:text-base [&_button]:min-h-12 [&_button]:text-base">
            <label className="col-span-2 grid min-w-0 gap-1 text-sm font-medium md:col-span-1">
              Search filings
              <input type="search" className="min-w-0 rounded-lg border border-border bg-card px-3 py-2" placeholder="Filing ID, keyword, or date" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">
              Filing type
              <select className="min-w-0 rounded-lg border border-border bg-card px-3 py-2" value={form} onChange={(event) => setForm(event.target.value)}>
                <option value="">All types</option>
                {forms.map((type) => <option key={type}>{type}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">
              Filing year
              <select className="min-w-0 rounded-lg border border-border bg-card px-3 py-2" value={year} onChange={(event) => setYear(event.target.value)}>
                <option value="">All years</option>
                {years.map((year) => <option key={year}>{year}</option>)}
              </select>
            </label>
            <button type="button" disabled={!query && !form && !year} className="col-span-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-primary enabled:hover:bg-muted disabled:opacity-50 md:col-span-1" onClick={() => { setQuery(""); setForm(""); setYear(""); }}>
              Clear filters
            </button>
          </div>
          <p className="mt-4 mb-3 text-sm text-muted-foreground" role="status">
            {`${matchCount} ${filtered ? "matching " : ""}${matchCount === 1 ? "filing" : "filings"}`}
            {matchCount > 0 && <span> · {view === "timeline" ? "Oldest first" : "Latest first"}</span>}
          </p>
          {groups.length === 0 && <p className="mt-4">No filings match these filters.</p>}
          {view === "timeline" ? (
            <div className="divide-y divide-border rounded-lg border border-border bg-card px-4 sm:px-6 lg:px-8">
              {groups.map(([year, group]) => (
                <section key={year} aria-label={`Filings in ${year}`} className="grid min-w-0 gap-4 py-5 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-8 sm:py-6">
                  <div>
                    <h2 className="text-2xl font-semibold tracking-tight tabular-nums text-primary">{year}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{group.length} {group.length === 1 ? "filing" : "filings"}</p>
                  </div>
                  <ol className="ml-1 min-w-0">
                    {group.map((entry) => <FilingItem key={entry.event.sourceRow} entry={entry} related={relatedFilings.get(entry.event.sourceRow) ?? []} timeline highlight={highlightedSource === `filing-${entry.event.sourceRow}`} />)}
                  </ol>
                </section>
              ))}
            </div>
          ) : matchCount > 0 && (
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
              {matching.toReversed().map((entry) => <FilingItem key={entry.event.sourceRow} entry={entry} related={relatedFilings.get(entry.event.sourceRow) ?? []} timeline={false} highlight={highlightedSource === `filing-${entry.event.sourceRow}`} />)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
