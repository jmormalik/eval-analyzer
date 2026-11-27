export function StatCard({
  label,
  value,
  sub,
  hint,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  hint?: string;
  accent?: "indigo" | "emerald" | "amber" | "rose";
}) {
  const accentText =
    accent === "indigo"
      ? "text-indigo-600"
      : accent === "emerald"
        ? "text-emerald-600"
        : accent === "amber"
          ? "text-amber-600"
          : accent === "rose"
            ? "text-rose-600"
            : "text-zinc-900";

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-1.5 text-sm font-medium text-zinc-500">
        {label}
      </div>
      <div className={`mt-2 text-3xl font-bold ${accentText}`}>{value}</div>
      {sub && <div className="mt-1 text-sm text-zinc-500">{sub}</div>}
      {hint && <div className="mt-2 text-xs leading-relaxed text-zinc-400">{hint}</div>}
    </div>
  );
}
