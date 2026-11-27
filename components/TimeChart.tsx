export function TimeChart({
  histogram,
  busiestHour,
}: {
  histogram: number[];
  busiestHour: number | null;
}) {
  const max = Math.max(1, ...histogram);
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
      <div className="text-base font-semibold text-zinc-900">
        시간대별 평가 분포
      </div>
      <div className="mt-0.5 text-sm text-zinc-500">
        {busiestHour !== null
          ? `가장 활발한 시간대는 ${busiestHour}시입니다`
          : "언제 주로 평가하는지 보여줍니다"}
      </div>
      <div className="mt-1.5 flex items-center gap-4 text-xs text-zinc-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-indigo-400" />
          밤·새벽
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-400" />
          낮
        </span>
      </div>

      <div className="mt-5 flex h-44 items-end gap-[3px]">
        {histogram.map((count, hour) => {
          const heightPct = (count / max) * 100;
          const isNight = hour < 6 || hour >= 22;
          return (
            <div
              key={hour}
              className="group relative flex flex-1 flex-col items-center justify-end"
            >
              <div
                className={`w-full rounded-t transition-all ${
                  isNight ? "bg-indigo-400" : "bg-emerald-400"
                } group-hover:opacity-70`}
                style={{ height: `${Math.max(heightPct, count > 0 ? 4 : 0)}%` }}
              />
              <div className="pointer-events-none absolute -top-8 z-10 hidden whitespace-nowrap rounded-md bg-zinc-900 px-2 py-1 text-xs text-white shadow-lg group-hover:block">
                {hour}시 · {count}건
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-zinc-400">
        <span>0시</span>
        <span>6시</span>
        <span>12시</span>
        <span>18시</span>
        <span>23시</span>
      </div>
    </div>
  );
}
