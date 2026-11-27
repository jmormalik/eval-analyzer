import { NextResponse } from "next/server";
import { readScan } from "@/lib/cache";

export const dynamic = "force-dynamic";

// Returns the last persisted scan result (or {result:null} if none yet), so the
// page can render the 명단 without triggering a new scan.
export async function GET() {
  const result = await readScan();
  return NextResponse.json({ result });
}
