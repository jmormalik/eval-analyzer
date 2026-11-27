import { listCadets, fetchCancellations } from "@/lib/scan";
import { writeScan, type Canceller, type ScanResult } from "@/lib/cache";

export const dynamic = "force-dynamic";
export const maxDuration = 1800;

// Streams NDJSON so the client can fill the list live — a full scan is ~1s/user.
// It ALSO persists the result to disk (incrementally, so a shutdown mid-scan
// keeps whatever was found) for /api/cancellers/latest to serve without re-scanning.
// Events: {type:"meta",total} · {type:"progress",scanned,skipped} ·
//         {type:"hit", ...canceller} · {type:"done"} · {type:"error",message}
export async function GET(req: Request) {
  const url = new URL(req.url);
  const campus = Number(url.searchParams.get("campus") ?? 69);
  const cursus = Number(url.searchParams.get("cursus") ?? 21); // 42cursus, excludes piscine
  const max = Math.min(Number(url.searchParams.get("max") ?? 5000), 5000);
  const pages = Math.min(Number(url.searchParams.get("pages") ?? 1), 4);
  // Ignore cancellations before this date (default: drop 2024 and earlier).
  const since = url.searchParams.get("since") ?? "2025-01-01";

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));

      const result: ScanResult = {
        generatedAt: new Date().toISOString(),
        campus,
        cursus,
        total: 0,
        scanned: 0,
        skipped: 0,
        complete: false,
        hits: [],
      };
      const save = () => writeScan(result).catch(() => {});

      try {
        const users = await listCadets(campus, cursus, max);
        result.total = users.length;
        send({ type: "meta", total: users.length, campus });
        await save();

        for (const u of users) {
          try {
            const entries = await fetchCancellations(u.login, pages, since, u.createdAt);
            if (entries.length > 0) {
              const hit: Canceller = {
                login: u.login,
                displayname: u.displayname,
                image: u.image,
                count: entries.length,
                points: entries.reduce((s, e) => s - e.sum, 0),
                entries,
              };
              result.hits.push(hit);
              result.hits.sort((a, b) => b.count - a.count || b.points - a.points);
              send({ type: "hit", ...hit });
              await save(); // persist as soon as we find someone
            }
          } catch {
            // A persistent throttle on one user shouldn't abort the whole scan.
            result.skipped++;
          }
          result.scanned++;
          send({ type: "progress", scanned: result.scanned, skipped: result.skipped });
          if (result.scanned % 25 === 0) await save();
          // The 42 API allows ~2 req/s; ~1.8/s keeps margin against 429s.
          await new Promise((r) => setTimeout(r, 550));
        }
        result.complete = true;
        await save();
        send({ type: "done", skipped: result.skipped });
      } catch (err) {
        await save();
        send({
          type: "error",
          message: err instanceof Error ? err.message : "Unknown error",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
    },
  });
}
