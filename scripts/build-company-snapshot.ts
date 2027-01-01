import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileDatasetSource } from "../src/company/ingestion/source";
import { buildCompanySnapshot } from "../src/company/snapshot/build";
import { snapshotPath } from "../src/company/snapshot/load";

const source = fileDatasetSource(path.resolve(process.argv[2] ?? "filings.json"));
const snapshot = await buildCompanySnapshot(source);
await mkdir(path.dirname(snapshotPath), { recursive: true });
const tempPath = `${snapshotPath}.${randomUUID()}.tmp`;
try {
  await writeFile(tempPath, JSON.stringify(snapshot, null, 2) + "\n", "utf8");
  await rename(tempPath, snapshotPath);
} finally {
  await rm(tempPath, { force: true });
}
console.log(`Company snapshot generated (${snapshot.status}).`);
