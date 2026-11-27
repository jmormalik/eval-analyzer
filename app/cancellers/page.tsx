"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

interface CancelEntry {
  date: string;
  sum: number;
  reason: string;
}

interface Hit {
  login: string;
  displayname: string | null;
  image: string | null;
  count: number;
  points: number;
  entries: CancelEntry[];
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  return `${fmtDate(iso)} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
}

export default function CancellersPage() {
  const [running, setRunning] = useState(false);
  const [total, setTotal] = useState(0);
  const [scanned, setScanned] = useState(0);
  const [skipped, setSkipped] = useState(0);
  const [hits, setHits] = useState<Hit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // On visit, show the last saved scan without re-running anything.
  useEffect(() => {
    fetch("/api/cancellers/latest")
      .then((r) => r.json())
      .then(({ result }) => {
        if (!result) return;
        setHits(result.hits ?? []);
        setTotal(result.total ?? 0);
        setScanned(result.scanned ?? 0);
        setSkipped(result.skipped ?? 0);
        setGeneratedAt(result.generatedAt ?? null);
        setComplete(Boolean(result.complete));
      })
      .catch(() => {});
  }, []);

  async function scan() {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setRunning(true);
    setError(null);
    setHits([]);
    setScanned(0);
    setSkipped(0);
    setTotal(0);
    setComplete(false);
    setGeneratedAt(new Date().toISOString());

    try {
      const res = await fetch(`/api/cancellers`, { signal: ac.signal });
      if (!res.body) throw new Error("스트림을 열 수 없습니다");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "meta") setTotal(ev.total);
          else if (ev.type === "progress") {
            setScanned(ev.scanned);
            setSkipped(ev.skipped ?? 0);
          }
          else if (ev.type === "hit")
            setHits((prev) =>
              [...prev, ev as Hit].sort(
                (a, b) => b.count - a.count || b.points - a.points,
              ),
            );
          else if (ev.type === "done") setComplete(true);
          else if (ev.type === "error") setError(ev.message);
        }
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }

  function stop() {
    abortRef.current?.abort();
    setRunning(false);
  }

  const pct = total ? Math.round((scanned / total) * 100) : 0;

  return (
    <main className="min-h-screen bg-gradient-to-b from-rose-50 via-zinc-50 to-zinc-50 px-6 py-10">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          href="/"
          className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
        >
          ← 성향 분석기로
        </Link>

        <h1 className="mt-4 text-3xl font-bold text-zinc-900">
          🚫 평가 취소자 명단
        </h1>
        <p className="mt-2 text-zinc-600">
          경산 캠퍼스 <b>본과정(42cursus) 전체 인원</b>의 포인트 기록을 훑어서,
          잡힌 평가를 <b>취소한 적 있는 사람</b>만 걸러냅니다. (피시너 제외 · 2024년
          이전 및 <b>계정 생성 후 40일(라피신 기간)</b> 취소 제외) — 전체 스캔이라
          3~4분 걸려요.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {!running ? (
            <button
              onClick={scan}
              className="rounded-xl bg-rose-600 px-6 py-2.5 font-semibold text-white shadow-sm transition hover:bg-rose-500"
            >
              {generatedAt ? "다시 스캔" : "스캔 시작"}
            </button>
          ) : (
            <button
              onClick={stop}
              className="rounded-xl border border-zinc-300 bg-white px-6 py-2.5 font-semibold text-zinc-700 shadow-sm transition hover:bg-zinc-50"
            >
              중지
            </button>
          )}
          {generatedAt && (
            <span className="text-sm text-zinc-500">
              마지막 스캔: {fmtDateTime(generatedAt)}
              {running
                ? " · 진행 중"
                : complete
                  ? " · 완료"
                  : " · 중단됨(부분 결과)"}
            </span>
          )}
        </div>

        {(running || scanned > 0) && (
          <div className="mt-5">
            <div className="mb-1 flex justify-between text-sm text-zinc-500">
              <span>
                {scanned} / {total || "…"} 명 스캔
                {running && " 중…"}
                {skipped > 0 && ` · ${skipped}명 건너뜀(제한)`}
              </span>
              <span>취소자 {hits.length}명 발견</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
              <div
                className="h-full rounded-full bg-rose-500 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-700">
            {error}
          </div>
        )}

        <ul className="mt-6 space-y-2">
          {hits.map((h, i) => {
            const expanded = open === h.login;
            return (
              <li
                key={h.login}
                className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm"
              >
                <div className="flex items-stretch">
                  <button
                    onClick={() => setOpen(expanded ? null : h.login)}
                    className="flex min-w-0 flex-1 items-center gap-4 p-4 text-left transition hover:bg-zinc-50"
                  >
                    <span className="w-6 shrink-0 text-center font-bold text-zinc-400">
                      {i + 1}
                    </span>
                    {h.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={h.image}
                        alt={h.login}
                        className="h-11 w-11 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-lg">
                        🧑
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-zinc-900">{h.login}</div>
                      <div className="truncate text-sm text-zinc-500">
                        {h.displayname ?? ""}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-lg font-bold text-rose-600">
                        {h.count}회 취소
                      </div>
                      <div className="text-xs text-zinc-400">-{h.points}점</div>
                    </div>
                  </button>
                  <a
                    href={`https://profile.intra.42.fr/users/${h.login}`}
                    target="_blank"
                    rel="noreferrer"
                    title={`${h.login} 인트라 프로필 열기`}
                    aria-label={`${h.login} 인트라 프로필 열기`}
                    className="flex w-14 shrink-0 items-center justify-center border-l border-zinc-100 text-xl text-zinc-400 transition hover:bg-indigo-50 hover:text-indigo-600"
                  >
                    →
                  </a>
                </div>
                {expanded && (
                  <ul className="border-t border-zinc-100 bg-zinc-50 px-4 py-2 text-sm">
                    {h.entries.map((e, j) => (
                      <li
                        key={j}
                        className="flex justify-between gap-3 py-1 text-zinc-600"
                      >
                        <span>{fmtDate(e.date)}</span>
                        <span className="truncate text-zinc-500">{e.reason}</span>
                        <span className="font-medium text-rose-600">{e.sum}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>

        {!running && scanned > 0 && hits.length === 0 && !error && (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-600 shadow-sm">
            스캔한 {scanned}명 중 평가를 취소한 사람이 없습니다. 👍
          </div>
        )}

        <p className="mt-8 text-center text-xs text-zinc-400">
          취소자 계정의 correction_point_historics에서 sum &lt; 0 이면서 사유에
          &apos;cancel&apos;이 포함된 항목을 집계합니다.
        </p>
      </div>
    </main>
  );
}
