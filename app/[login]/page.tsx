"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import type {
  Analysis,
  Bundle,
  EvalHighlight,
  Segment,
  Tone,
} from "@/lib/analyze";
import { StatCard } from "@/components/StatCard";
import { BarList } from "@/components/BarList";
import { TimeChart } from "@/components/TimeChart";

const SEGMENTS: { key: Segment; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "cursus", label: "본과정" },
  { key: "piscine", label: "피신" },
];

export default function ResultPage({
  params,
}: {
  params: Promise<{ login: string }>;
}) {
  const { login } = use(params);
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [segment, setSegment] = useState<Segment>("all");

  useEffect(() => {
    let cancelled = false;
    setBundle(null);
    setError(null);
    setSegment("all");

    fetch(`/api/analyze/${encodeURIComponent(login)}`)
      .then(async (res) => {
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(
            json.code === "USER_NOT_FOUND"
              ? `'${login}' 유저를 찾을 수 없습니다`
              : json.code === "RATE_LIMITED"
                ? "42 API 요청 한도에 도달했습니다. 잠시 후 다시 시도하세요."
                : json.error || "분석에 실패했습니다",
          );
          return;
        }
        setBundle(json as Bundle);
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      });

    return () => {
      cancelled = true;
    };
  }, [login]);

  const data = bundle?.segments[segment] ?? null;

  return (
    <main className="min-h-screen bg-gradient-to-b from-indigo-50 via-zinc-50 to-zinc-50 px-6 py-10">
      <div className="mx-auto w-full max-w-4xl">
        <Link
          href="/"
          className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
        >
          ← 다른 유저 분석하기
        </Link>

        <h1 className="mt-4 text-3xl font-bold text-zinc-900">
          {login}
          <span className="ml-2 text-lg font-normal text-zinc-500">
            의 평가 성향 리포트
          </span>
        </h1>

        {bundle && bundle.counts.all > 0 && (
          <div className="mt-5 inline-flex rounded-xl border border-zinc-200 bg-white p-1 shadow-sm">
            {SEGMENTS.map((s) => {
              const active = segment === s.key;
              return (
                <button
                  key={s.key}
                  onClick={() => setSegment(s.key)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-zinc-600 hover:bg-zinc-100"
                  }`}
                >
                  {s.label}
                  <span
                    className={`ml-1.5 text-xs ${active ? "text-indigo-100" : "text-zinc-400"}`}
                  >
                    {bundle.counts[s.key]}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {!bundle && !error && <LoadingState login={login} />}

        {error && (
          <div className="mt-10 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-700">
            {error}
          </div>
        )}

        {data && data.total === 0 && (
          <div className="mt-8 rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-600 shadow-sm">
            {segment === "all"
              ? "분석할 평가 기록이 없습니다. (아직 평가를 한 적이 없거나, 공개된 데이터가 없습니다)"
              : `${SEGMENTS.find((s) => s.key === segment)?.label} 평가 기록이 없습니다. 다른 탭을 눌러보세요.`}
          </div>
        )}

        {bundle && data && data.total > 0 && (
          <Result data={data} bundle={bundle} segment={segment} />
        )}
      </div>
    </main>
  );
}

function fmtDuration(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h}시간 ${rem}분` : `${h}시간`;
}

function EvalHighlightCard({
  title,
  emoji,
  accent,
  h,
}: {
  kind: "slow" | "fast";
  title: string;
  emoji: string;
  accent: "violet" | "amber";
  h: EvalHighlight;
}) {
  const badge =
    accent === "violet"
      ? "bg-violet-100 text-violet-700"
      : "bg-amber-100 text-amber-700";
  return (
    <div className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-semibold text-zinc-900">
          <span className="text-xl">{emoji}</span>
          {title}
        </div>
        <span
          className={`rounded-full px-3 py-1 text-sm font-bold ${badge}`}
        >
          {fmtDuration(h.durationMin)}
        </span>
      </div>

      <div className="mt-3 space-y-1.5 text-sm">
        <div className="flex gap-2">
          <span className="w-16 shrink-0 text-zinc-400">과제</span>
          <span className="font-medium text-zinc-700">{h.project ?? "—"}</span>
        </div>
        <div className="flex gap-2">
          <span className="w-16 shrink-0 text-zinc-400">날짜</span>
          <span className="text-zinc-600">{fmtDate(h.date)}</span>
        </div>
        <div className="flex gap-2">
          <span className="w-16 shrink-0 text-zinc-400">점수</span>
          <span className="text-zinc-600">
            {h.mark !== null ? `${h.mark}점` : "—"}
          </span>
        </div>
        <div className="flex gap-2">
          <span className="w-16 shrink-0 text-zinc-400">피평가자</span>
          <span className="flex flex-wrap gap-x-2 gap-y-1">
            {h.correcteds.length > 0 ? (
              h.correcteds.map((login) => (
                <a
                  key={login}
                  href={`https://profile.intra.42.fr/users/${login}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-indigo-600 hover:text-indigo-500 hover:underline"
                >
                  {login}
                </a>
              ))
            ) : (
              <span className="text-zinc-500">—</span>
            )}
          </span>
        </div>
      </div>

      {h.comment && (
        <div className="mt-3 rounded-xl border border-zinc-100 bg-zinc-50 p-3 text-sm text-zinc-600">
          <div className="mb-1 text-xs font-semibold text-zinc-400">
            평가자 코멘트
          </div>
          <p className="whitespace-pre-wrap break-words">{h.comment}</p>
        </div>
      )}

      <div className="mt-3">
        <div className="mb-1 text-xs font-semibold text-zinc-400">
          피평가자 피드백 로그
        </div>
        {h.feedbacks.length > 0 ? (
          <ul className="space-y-2">
            {h.feedbacks.map((f, i) => (
              <li
                key={i}
                className="rounded-xl border border-zinc-100 bg-white p-3 text-sm shadow-sm"
              >
                <div className="text-amber-500">
                  {f.rating !== null ? (
                    <>
                      {"★".repeat(f.rating)}
                      <span className="text-zinc-300">
                        {"★".repeat(Math.max(0, 5 - f.rating))}
                      </span>
                      <span className="ml-1 text-xs text-zinc-400">
                        {f.rating}/5
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-zinc-400">평점 없음</span>
                  )}
                </div>
                {f.comment && (
                  <p className="mt-1 whitespace-pre-wrap break-words text-zinc-600">
                    {f.comment}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-400">남긴 피드백이 없습니다.</p>
        )}
      </div>
    </div>
  );
}

function LoadingState({ login }: { login: string }) {
  return (
    <div className="mt-16 flex flex-col items-center gap-4 py-16 text-zinc-500">
      <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-zinc-200 border-t-indigo-500" />
      <div>{login}의 평가 기록을 불러오는 중...</div>
    </div>
  );
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

const toneStyles: Record<Tone, { card: string; circle: string }> = {
  emerald: { card: "border-emerald-200 bg-emerald-50", circle: "bg-emerald-100" },
  indigo: { card: "border-indigo-200 bg-indigo-50", circle: "bg-indigo-100" },
  amber: { card: "border-amber-200 bg-amber-50", circle: "bg-amber-100" },
  rose: { card: "border-rose-200 bg-rose-50", circle: "bg-rose-100" },
  sky: { card: "border-sky-200 bg-sky-50", circle: "bg-sky-100" },
  violet: { card: "border-violet-200 bg-violet-50", circle: "bg-violet-100" },
  zinc: { card: "border-zinc-200 bg-zinc-50", circle: "bg-zinc-100" },
};

function Result({
  data,
  bundle,
  segment,
}: {
  data: Analysis;
  bundle: Bundle;
  segment: Segment;
}) {
  const negFlags = data.flags.filter((f) => !f.positive);
  const segLabel =
    segment === "cursus" ? "본과정" : segment === "piscine" ? "피신" : "전체";

  return (
    <>
      {/* One-line summary */}
      <p className="mt-6 rounded-2xl border border-indigo-100 bg-indigo-50 p-5 text-zinc-700">
        <b>{segLabel}</b> 기준 <b>{data.total}건</b>의 평가를 분석했어요.{" "}
        <b>{data.uniqueStudents}명</b>의 동료를 평가했고, 여기에 쏟은 시간을 모두
        더하면 약 <b>{data.totalHoursSpent.toFixed(1)}시간</b>이에요.
        {data.firstEval && (
          <>
            {" "}
            ({fmtDate(data.firstEval)} ~ {fmtDate(data.lastEval)})
          </>
        )}
        {segment === "all" && (
          <span className="mt-2 block text-sm text-zinc-500">
            ※ 전체 <b>{bundle.counts.all}건</b> = 본과정{" "}
            <b>{bundle.counts.cursus}건</b> + 피신{" "}
            <b>{bundle.counts.piscine}건</b>. 다른 통계 사이트는 보통 본과정만
            세기 때문에 그쪽 숫자는 <b>{bundle.counts.cursus}</b>에 가깝습니다.
          </span>
        )}
      </p>

      {/* Persona badges */}
      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-400">
          한눈에 보는 성향
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {data.personas.map((p, i) => {
            const t = toneStyles[p.tone];
            return (
              <div
                key={i}
                className={`flex items-start gap-4 rounded-2xl border p-4 shadow-sm transition hover:shadow-md ${t.card}`}
              >
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-2xl ${t.circle}`}
                >
                  {p.emoji}
                </span>
                <div>
                  <div className="font-bold text-zinc-900">{p.title}</div>
                  <div className="mt-0.5 text-sm leading-relaxed text-zinc-600">
                    {p.detail}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Key numbers */}
      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-400">
          핵심 지표
        </h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <StatCard
            label={`${segLabel} 평가 횟수`}
            accent="indigo"
            value={`${data.total}건`}
            sub={
              segment === "all"
                ? `본과정 ${bundle.counts.cursus} · 피신 ${bundle.counts.piscine}`
                : `${data.uniqueStudents}명의 동료를 평가`
            }
            hint={
              segment === "all"
                ? "본과정(42cursus)만 세는 사이트에서는 보통 '본과정' 숫자가 표시돼요."
                : `${segLabel} 과정에서 완료한 평가 개수예요.`
            }
          />
          <StatCard
            label="평균 점수"
            accent="indigo"
            value={data.avgMark !== null ? data.avgMark.toFixed(0) : "—"}
            sub="/ 100점"
            hint="이 사람이 준 점수의 평균. 높을수록 후한 평가자예요."
          />
          <StatCard
            label="긍정 평가 비율"
            accent="emerald"
            value={
              data.positiveRate !== null ? `${data.positiveRate.toFixed(0)}%` : "—"
            }
            hint="통과·우수 등 긍정적 플래그를 준 비율이에요."
          />
          <StatCard
            label="평가당 소요시간"
            value={
              data.medianDurationMin !== null
                ? `${data.medianDurationMin.toFixed(0)}분`
                : "—"
            }
            sub={
              data.avgDurationMin !== null
                ? `평균 ${data.avgDurationMin.toFixed(0)}분`
                : undefined
            }
            hint="한 건 평가에 보통 걸리는 시간(중앙값)이에요."
          />
          <StatCard
            label="평균 코멘트 길이"
            value={
              data.avgCommentLength !== null
                ? `${data.avgCommentLength.toFixed(0)}자`
                : "—"
            }
            sub={`최장 ${data.longestComment}자`}
            hint="평가 때 남긴 피드백 글의 평균 길이예요."
          />
          <StatCard
            label="받은 평점"
            accent="amber"
            value={
              data.avgRatingReceived !== null
                ? data.avgRatingReceived.toFixed(2)
                : "—"
            }
            sub={data.ratingCount > 0 ? `/ 5점 · ${data.ratingCount}명 응답` : "응답 없음"}
            hint="평가받은 동료들이 이 사람의 평가에 매긴 만족도예요."
          />
          <StatCard
            label="평가 속도 범위"
            value={
              data.fastestMin !== null
                ? `${data.fastestMin.toFixed(0)}~${data.slowestMin?.toFixed(0)}분`
                : "—"
            }
            hint="가장 빨리 끝낸 평가 ~ 가장 오래 걸린 평가."
          />
        </div>
      </section>

      {/* Distributions */}
      <section className="mt-8 grid gap-4 lg:grid-cols-2">
        <BarList
          title="점수 분포"
          subtitle="어떤 점수를 얼마나 자주 줬는지"
          items={data.markBuckets}
          color="indigo"
        />
        <BarList
          title="소요시간 분포"
          subtitle="평가 한 건에 걸린 시간대별 횟수"
          items={data.durationBuckets}
          color="emerald"
        />
      </section>

      {/* Longest / shortest evaluation — who was evaluated + feedback log */}
      {(data.slowestEval || data.fastestEval) && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-400">
            가장 오래 / 짧게 걸린 평가
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {data.slowestEval && (
              <EvalHighlightCard
                kind="slow"
                title="가장 오래 걸린 평가"
                emoji="🐢"
                accent="violet"
                h={data.slowestEval}
              />
            )}
            {data.fastestEval && (
              <EvalHighlightCard
                kind="fast"
                title="가장 빨리 끝낸 평가"
                emoji="⚡"
                accent="amber"
                h={data.fastestEval}
              />
            )}
          </div>
        </section>
      )}

      {/* Flag breakdown — explains the "strict" persona */}
      <section className="mt-4">
        <BarList
          title="플래그 내역"
          subtitle="평가 결과로 어떤 판정(플래그)을 몇 번 줬는지 — 초록은 긍정, 빨강은 부정"
          items={data.flags.map((f) => ({
            label: f.name,
            count: f.count,
            positive: f.positive,
          }))}
        />
        {negFlags.length > 0 && (
          <p className="mt-3 rounded-xl border border-zinc-200 bg-white p-4 text-sm text-zinc-500">
            💡 <b className="text-rose-600">빨간 플래그</b>는 부정행위(Cheat),
            미완성·빈 제출(Empty work), 컴파일 실패 등 <b>통과시키지 않은</b> 평가를
            뜻해요. 많을수록 원칙에 엄격한 평가자입니다.
          </p>
        )}
      </section>

      {/* Time of day */}
      <section className="mt-4">
        <TimeChart histogram={data.hourHistogram} busiestHour={data.busiestHour} />
      </section>

      <p className="mt-8 text-center text-xs text-zinc-400">
        최근 최대 400건의 평가 기록을 기준으로 분석했습니다
      </p>
    </>
  );
}
