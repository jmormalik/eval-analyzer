import { NextResponse } from "next/server";
import { fetchEvaluations, ApiError } from "@/lib/ft42";
import { analyzeBundle } from "@/lib/analyze";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ login: string }> },
) {
  const { login } = await params;
  const clean = login.trim().toLowerCase();

  if (!/^[a-z0-9._-]{1,20}$/.test(clean)) {
    return NextResponse.json({ error: "Invalid login" }, { status: 400 });
  }

  try {
    const evals = await fetchEvaluations(clean);
    const result = analyzeBundle(clean, evals);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ApiError) {
      const status =
        err.code === "USER_NOT_FOUND" ? 404 : err.code === "RATE_LIMITED" ? 429 : 502;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
