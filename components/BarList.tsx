export interface BarItem {
  label: string;
  count: number;
  positive?: boolean; // for flag coloring
}

export function BarList({
  title,
  subtitle,
  items,
  color = "indigo",
  unit = "건",
}: {
  title: string;
  subtitle?: string;
  items: BarItem[];
  color?: "indigo" | "emerald";
  unit?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  const total = items.reduce((s, i) => s + i.count, 0);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
      <div className="text-base font-semibold text-zinc-900">{title}</div>
      {subtitle && <div className="mt-0.5 text-sm text-zinc-500">{subtitle}</div>}

      <div className="mt-4 space-y-2.5">
        {items.map((item) => {
          const pct = (item.count / max) * 100;
          const share = total ? (item.count / total) * 100 : 0;
          const barColor =
            item.positive === false
              ? "bg-rose-400"
              : item.positive === true
                ? "bg-emerald-400"
                : color === "emerald"
                  ? "bg-emerald-400"
                  : "bg-indigo-400";
          return (
            <div key={item.label} className="flex items-center gap-3">
              <div className="w-20 shrink-0 text-right text-sm text-zinc-600">
                {item.label}
              </div>
              <div className="relative h-6 flex-1 overflow-hidden rounded-md bg-zinc-100">
                <div
                  className={`h-full rounded-md ${barColor} transition-all`}
                  style={{ width: `${Math.max(pct, item.count > 0 ? 3 : 0)}%` }}
                />
              </div>
              <div className="w-24 shrink-0 text-sm text-zinc-500">
                <span className="font-semibold text-zinc-800">
                  {item.count}
                  {unit}
                </span>
                {total > 0 && (
                  <span className="ml-1 text-xs text-zinc-400">
                    {share.toFixed(0)}%
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
