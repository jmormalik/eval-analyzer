import type { ScaleTeam } from "./ft42";

export interface Bucket {
  label: string;
  count: number;
}

export interface FlagStat {
  name: string;
  count: number;
  positive: boolean;
}

/** One notable evaluation (e.g. the longest / shortest), with enough context to
 * show who was evaluated and what feedback was exchanged. */
export interface EvalHighlight {
  durationMin: number;
  correcteds: string[]; // evaluatee logins
  project: string | null;
  mark: number | null;
  date: string | null; // begin_at (ISO)
  comment: string | null; // the corrector's own comment on the eval
  // The evaluatees' feedback on this evaluation (rating out of 5 + optional text).
  feedbacks: { rating: number | null; comment: string | null }[];
}

export interface Analysis {
  login: string;
  total: number; // completed evaluations analyzed (all cursus)
  cursusCount: number; // 42cursus (main) evaluations — matches most 42 stat sites
  piscineCount: number; // C Piscine evaluations

  // Headline numbers
  avgMark: number | null;
  avgCommentLength: number | null;
  avgDurationMin: number | null;
  medianDurationMin: number | null;
  avgRatingReceived: number | null; // how correcteds rated this corrector (0-5)
  ratingCount: number;

  // Rich extras
  uniqueStudents: number;
  totalHoursSpent: number; // sum of eval durations, in hours
  firstEval: string | null; // ISO date
  lastEval: string | null;
  fastestMin: number | null;
  slowestMin: number | null;
  fastestEval: EvalHighlight | null; // the shortest evaluation, with details
  slowestEval: EvalHighlight | null; // the longest evaluation, with details
  longestComment: number;
  positiveRate: number | null; // % of evals with a positive flag
  busiestHour: number | null;

  markBuckets: Bucket[];
  durationBuckets: Bucket[];
  flags: FlagStat[]; // sorted by count desc
  hourHistogram: number[]; // length 24

  personas: Persona[];
}

export type Tone =
  | "emerald"
  | "indigo"
  | "amber"
  | "rose"
  | "sky"
  | "violet"
  | "zinc";

export interface Persona {
  emoji: string;
  title: string;
  detail: string; // plain-language explanation
  tone: Tone;
}

function mean(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function median(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function toHighlight(e: ScaleTeam, min: number): EvalHighlight {
  return {
    durationMin: min,
    correcteds: (e.correcteds ?? []).map((c) => c.login),
    project: e.team?.name ?? null,
    mark: typeof e.final_mark === "number" ? e.final_mark : null,
    date: e.begin_at ?? null,
    comment: (e.comment ?? "").trim() || null,
    feedbacks: (e.feedbacks ?? []).map((f) => ({
      rating: typeof f.rating === "number" ? f.rating : null,
      comment: (f.comment ?? "").trim() || null,
    })),
  };
}

export type Segment = "all" | "cursus" | "piscine";

export function classifyCursus(e: ScaleTeam): "cursus" | "piscine" | "other" {
  const path = e.team?.project_gitlab_path ?? "";
  if (path.includes("42-cursus")) return "cursus";
  if (path.includes("piscine")) return "piscine";
  return "other";
}

export interface Bundle {
  login: string;
  counts: Record<Segment, number>;
  segments: Record<Segment, Analysis>;
}

/**
 * Analyze the whole history plus each cursus segment separately, so the client
 * can switch between 전체 / 본과정 / 피신 without re-fetching.
 */
export function analyzeBundle(login: string, evals: ScaleTeam[]): Bundle {
  const cursusEvals = evals.filter((e) => classifyCursus(e) === "cursus");
  const piscineEvals = evals.filter((e) => classifyCursus(e) === "piscine");

  const segments: Record<Segment, Analysis> = {
    all: analyze(login, evals),
    cursus: analyze(login, cursusEvals),
    piscine: analyze(login, piscineEvals),
  };

  return {
    login,
    counts: {
      all: segments.all.total,
      cursus: segments.cursus.total,
      piscine: segments.piscine.total,
    },
    segments,
  };
}

export function analyze(login: string, evals: ScaleTeam[]): Analysis {
  const filled = evals.filter((e) => e.filled_at && e.begin_at);

  const cursusCount = filled.filter((e) => classifyCursus(e) === "cursus").length;
  const piscineCount = filled.filter((e) => classifyCursus(e) === "piscine").length;

  const marks = filled
    .map((e) => e.final_mark)
    .filter((m): m is number => typeof m === "number");

  const commentLengths = filled.map((e) => (e.comment ?? "").trim().length);

  // Keep each duration paired with its evaluation so we can surface the
  // longest / shortest as full records (not just the number of minutes).
  const durationPairs = filled
    .map((e) => {
      const begin = new Date(e.begin_at as string).getTime();
      const end = new Date(e.filled_at as string).getTime();
      return { e, min: (end - begin) / 60_000 };
    })
    .filter((p) => p.min >= 0 && p.min <= 180);
  const durations = durationPairs.map((p) => p.min);

  let fastestPair: { e: ScaleTeam; min: number } | null = null;
  let slowestPair: { e: ScaleTeam; min: number } | null = null;
  for (const p of durationPairs) {
    if (!fastestPair || p.min < fastestPair.min) fastestPair = p;
    if (!slowestPair || p.min > slowestPair.min) slowestPair = p;
  }

  const ratings = filled
    .flatMap((e) => e.feedbacks ?? [])
    .map((f) => f.rating)
    .filter((r): r is number => typeof r === "number");

  // Unique students corrected
  const students = new Set<string>();
  for (const e of filled) {
    for (const c of e.correcteds ?? []) students.add(c.login);
  }

  // Date range (based on begin_at)
  const times = filled
    .map((e) => new Date(e.begin_at as string).getTime())
    .filter((t) => !Number.isNaN(t));
  const firstEval = times.length ? new Date(Math.min(...times)).toISOString() : null;
  const lastEval = times.length ? new Date(Math.max(...times)).toISOString() : null;

  // Hour histogram
  const hourHistogram = new Array(24).fill(0) as number[];
  for (const e of filled) hourHistogram[new Date(e.begin_at as string).getHours()]++;
  const busiestHour =
    filled.length > 0
      ? hourHistogram.indexOf(Math.max(...hourHistogram))
      : null;

  // Flag breakdown
  const flagMap = new Map<string, FlagStat>();
  for (const e of filled) {
    if (!e.flag) continue;
    const key = e.flag.name;
    const cur = flagMap.get(key) ?? { name: key, count: 0, positive: e.flag.positive };
    cur.count++;
    flagMap.set(key, cur);
  }
  const flags = [...flagMap.values()].sort((a, b) => b.count - a.count);
  const positiveCount = filled.filter((e) => e.flag?.positive).length;

  // Mark distribution
  const markBuckets: Bucket[] = [
    { label: "0점", count: marks.filter((m) => m === 0).length },
    { label: "1–49", count: marks.filter((m) => m > 0 && m < 50).length },
    { label: "50–79", count: marks.filter((m) => m >= 50 && m < 80).length },
    { label: "80–99", count: marks.filter((m) => m >= 80 && m < 100).length },
    { label: "100", count: marks.filter((m) => m === 100).length },
    { label: "100+", count: marks.filter((m) => m > 100).length },
  ];

  // Duration distribution
  const durationBuckets: Bucket[] = [
    { label: "~10분", count: durations.filter((d) => d < 10).length },
    { label: "10–20분", count: durations.filter((d) => d >= 10 && d < 20).length },
    { label: "20–30분", count: durations.filter((d) => d >= 20 && d < 30).length },
    { label: "30–45분", count: durations.filter((d) => d >= 30 && d < 45).length },
    { label: "45분+", count: durations.filter((d) => d >= 45).length },
  ];

  const analysis: Analysis = {
    login,
    total: filled.length,
    cursusCount,
    piscineCount,
    avgMark: mean(marks),
    avgCommentLength: mean(commentLengths),
    avgDurationMin: mean(durations),
    medianDurationMin: median(durations),
    avgRatingReceived: mean(ratings),
    ratingCount: ratings.length,
    uniqueStudents: students.size,
    totalHoursSpent: durations.reduce((a, b) => a + b, 0) / 60,
    firstEval,
    lastEval,
    fastestMin: durations.length ? Math.min(...durations) : null,
    slowestMin: durations.length ? Math.max(...durations) : null,
    fastestEval: fastestPair ? toHighlight(fastestPair.e, fastestPair.min) : null,
    slowestEval: slowestPair ? toHighlight(slowestPair.e, slowestPair.min) : null,
    longestComment: commentLengths.length ? Math.max(...commentLengths) : 0,
    positiveRate: filled.length ? (positiveCount / filled.length) * 100 : null,
    busiestHour,
    markBuckets,
    durationBuckets,
    flags,
    hourHistogram,
    personas: [],
  };

  analysis.personas = derivePersonas(analysis);
  return analysis;
}

function derivePersonas(a: Analysis): Persona[] {
  const personas: Persona[] = [];

  if (a.avgMark !== null) {
    if (a.avgMark >= 105)
      personas.push({
        emoji: "🎁",
        title: "산타 평가자",
        detail: `평균 ${a.avgMark.toFixed(0)}점 — 보너스 점수까지 후하게 줍니다`,
        tone: "emerald",
      });
    else if (a.avgMark >= 95)
      personas.push({
        emoji: "😊",
        title: "후한 평가자",
        detail: `평균 ${a.avgMark.toFixed(0)}점 — 웬만하면 높은 점수를 줍니다`,
        tone: "emerald",
      });
    else if (a.avgMark < 75)
      personas.push({
        emoji: "🧊",
        title: "깐깐한 평가자",
        detail: `평균 ${a.avgMark.toFixed(0)}점 — 점수를 짜게 주는 편입니다`,
        tone: "sky",
      });
  }

  if (a.avgCommentLength !== null) {
    if (a.avgCommentLength >= 250)
      personas.push({
        emoji: "📝",
        title: "꼼꼼한 피드백러",
        detail: `평가 코멘트를 평균 ${a.avgCommentLength.toFixed(0)}자나 남깁니다`,
        tone: "indigo",
      });
    else if (a.avgCommentLength <= 30)
      personas.push({
        emoji: "🤐",
        title: "과묵한 평가자",
        detail: `코멘트가 평균 ${a.avgCommentLength.toFixed(0)}자로 짧습니다`,
        tone: "zinc",
      });
  }

  if (a.medianDurationMin !== null) {
    if (a.medianDurationMin >= 40)
      personas.push({
        emoji: "🔬",
        title: "정밀 검사관",
        detail: `평가 한 건에 보통 ${a.medianDurationMin.toFixed(0)}분을 들입니다`,
        tone: "violet",
      });
    else if (a.medianDurationMin <= 12)
      personas.push({
        emoji: "⚡",
        title: "스피드러너",
        detail: `평가 한 건을 보통 ${a.medianDurationMin.toFixed(0)}분 만에 끝냅니다`,
        tone: "amber",
      });
  }

  const nightCount =
    a.hourHistogram.slice(0, 6).reduce((s, n) => s + n, 0) +
    a.hourHistogram.slice(22).reduce((s, n) => s + n, 0);
  const morningCount = a.hourHistogram.slice(6, 11).reduce((s, n) => s + n, 0);
  if (a.total > 0) {
    if (nightCount / a.total >= 0.3)
      personas.push({
        emoji: "🦉",
        title: "올빼미형",
        detail: `평가의 ${((nightCount / a.total) * 100).toFixed(0)}%를 밤·새벽(22시~6시)에 합니다`,
        tone: "indigo",
      });
    else if (morningCount / a.total >= 0.4)
      personas.push({
        emoji: "🐓",
        title: "아침형",
        detail: `평가의 ${((morningCount / a.total) * 100).toFixed(0)}%를 오전(6시~11시)에 합니다`,
        tone: "amber",
      });
  }

  // Strictness on cheating — with a clear explanation of what a negative flag is
  const negativeFlags = a.flags.filter((f) => !f.positive);
  const negTotal = negativeFlags.reduce((s, f) => s + f.count, 0);
  if (negTotal >= 5) {
    const names = negativeFlags
      .slice(0, 3)
      .map((f) => `${f.name} ${f.count}회`)
      .join(", ");
    personas.push({
      emoji: "🚨",
      title: "원칙주의자",
      detail: `부정 플래그(부정행위·미완성 등)를 ${negTotal}번 매겼습니다 (${names})`,
      tone: "rose",
    });
  }

  if (a.avgRatingReceived !== null && a.ratingCount >= 5) {
    if (a.avgRatingReceived >= 4.6)
      personas.push({
        emoji: "⭐",
        title: "믿음직한 평가자",
        detail: `피평가자들이 매긴 평점이 ${a.avgRatingReceived.toFixed(1)}/5로 매우 높습니다`,
        tone: "amber",
      });
    else if (a.avgRatingReceived < 3.5)
      personas.push({
        emoji: "💢",
        title: "호불호 평가자",
        detail: `피평가자 평점이 ${a.avgRatingReceived.toFixed(1)}/5로 낮은 편입니다`,
        tone: "rose",
      });
  }

  if (personas.length === 0)
    personas.push({
      emoji: "🧑‍⚖️",
      title: "균형 잡힌 평가자",
      detail: "특별히 튀는 성향 없이 무난하게 평가합니다",
      tone: "zinc",
    });

  return personas;
}
