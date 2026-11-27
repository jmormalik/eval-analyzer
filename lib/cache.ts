// Persisted result of the last cancellers scan, so the page can show the list
// without re-scanning. Stored as a plain JSON file in the project (survives
// process restarts, unlike /tmp).
import { promises as fs } from "fs";
import path from "path";

export interface CancelEntry {
  date: string;
  sum: number;
  reason: string;
}

export interface Canceller {
  login: string;
  displayname: string | null;
  image: string | null;
  count: number;
  points: number;
  entries: CancelEntry[];
}

export interface ScanResult {
  generatedAt: string; // ISO — when the scan started
  campus: number;
  cursus: number;
  total: number; // cadets to scan
  scanned: number;
  skipped: number;
  complete: boolean; // false while a scan is still in progress / interrupted
  hits: Canceller[];
}

const FILE = path.join(process.cwd(), "data", "cancellers.json");

export async function readScan(): Promise<ScanResult | null> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as ScanResult;
  } catch {
    return null;
  }
}

export async function writeScan(result: ScanResult): Promise<void> {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  // Write atomically so a shutdown mid-write can't corrupt the file.
  const tmp = `${FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(result), "utf8");
  await fs.rename(tmp, FILE);
}
