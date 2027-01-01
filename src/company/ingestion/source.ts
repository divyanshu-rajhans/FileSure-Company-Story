import { readFile } from "node:fs/promises";

export interface DatasetSource {
  read(): Promise<string>;
}

export function fileDatasetSource(path: string | URL): DatasetSource {
  return { read: () => readFile(path, "utf8") };
}
