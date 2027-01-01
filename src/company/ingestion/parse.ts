import { datasetEnvelopeSchema, rawFilingSchema, type RawFiling } from "./schemas";
import type { DatasetSource } from "./source";

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface AcceptedFiling {
  row: number;
  filing: RawFiling;
}

export interface RejectedFiling {
  row: number;
  filingId?: string;
  issues: ValidationIssue[];
}

export type DatasetResult =
  | { status: "invalid"; issues: ValidationIssue[] }
  | {
      status: "ready" | "partial" | "empty";
      company: string;
      note?: string;
      accepted: AcceptedFiling[];
      rejected: RejectedFiling[];
    };

function describeIssues(issues: readonly { path: PropertyKey[]; message: string }[]) {
  return issues.map((issue) => ({
    path: issue.path.map(String).join("."),
    message: issue.message,
  }));
}

export async function ingestDataset(source: DatasetSource): Promise<DatasetResult> {
  let contents: string;
  try {
    contents = await source.read();
  } catch {
    return { status: "invalid", issues: [{ path: "", message: "The dataset could not be read." }] };
  }

  let input: unknown;
  try {
    input = JSON.parse(contents.replace(/^\uFEFF/, ""));
  } catch {
    return { status: "invalid", issues: [{ path: "", message: "The dataset must contain valid JSON." }] };
  }

  const envelope = datasetEnvelopeSchema.safeParse(input);
  if (!envelope.success) {
    return { status: "invalid", issues: describeIssues(envelope.error.issues) };
  }

  const { company, note, filings } = envelope.data;
  const accepted: AcceptedFiling[] = [];
  const rejected: RejectedFiling[] = [];

  for (const [index, inputFiling] of filings.entries()) {
    const row = index + 1;
    const parsed = rawFilingSchema.safeParse(inputFiling);
    if (parsed.success) {
      accepted.push({ row, filing: parsed.data });
      continue;
    }

    const id = inputFiling && typeof inputFiling === "object" && "id" in inputFiling
      ? inputFiling.id
      : undefined;
    rejected.push({
      row,
      filingId: typeof id === "string" && id.trim() ? id : undefined,
      issues: describeIssues(parsed.error.issues),
    });
  }

  let status: "ready" | "partial" | "empty" = "ready";
  if (accepted.length === 0) status = "empty";
  else if (rejected.length > 0) status = "partial";

  return { status, company, note, accepted, rejected };
}
