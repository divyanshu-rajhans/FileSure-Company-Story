import type { TimelineEvent } from "../analytics/schema";
import type { CanonicalFiling } from "../preprocessing/schema";

export function getTimelineEntries(events: TimelineEvent[], filings: CanonicalFiling[]) {
  const byRow = new Map(filings.map((filing) => [filing.sources[0].row, filing]));
  return events.flatMap((event) => {
    const filing = byRow.get(event.sourceRow);
    return filing ? [{ event, filing, year: event.filedOn.slice(0, 4) }] : [];
  });
}

export type TimelineEntry = ReturnType<typeof getTimelineEntries>[number];

export function groupTimeline(entries: TimelineEntry[], filters: { form: string; year: string; query: string }) {
  const terms = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const groups = new Map<string, TimelineEntry[]>();
  for (const entry of entries) {
    const { year, event, filing } = entry;
    if ((filters.form && filters.form !== event.form) || (filters.year && filters.year !== year)) continue;
    if (terms.length) {
      const text = [
        event.label, event.filedOn, event.form, filing.status,
        filing.status === "superseded" ? filing.supersededBy : "",
        ...filing.sources.flatMap(({ row, reported }) => [`row ${row}`, ...Object.values(reported).flat()]),
      ].join(" ").toLowerCase();
      if (!terms.every((term) => text.includes(term))) continue;
    }
    const group = groups.get(year);
    if (group) group.push(entry);
    else groups.set(year, [entry]);
  }
  return [...groups.entries()];
}
