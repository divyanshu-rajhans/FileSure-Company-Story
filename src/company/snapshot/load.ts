import { readFile } from "node:fs/promises";
import path from "node:path";
import { companySnapshotSchema, type CompanySnapshot } from "./schema";

export const snapshotPath = path.join(process.cwd(), "generated", "company-snapshot.json");

export async function loadCompanySnapshot(): Promise<CompanySnapshot> {
  const contents = await readFile(snapshotPath, "utf8");
  return companySnapshotSchema.parse(JSON.parse(contents));
}
