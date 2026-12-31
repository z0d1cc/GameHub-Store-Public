export function BarsChart({
  data,
  height = 190,
  formatValue,
  labelEvery = 1,
}: {
  data: { label: string; value: number }[];
  height?: number;
  formatValue?: (value: number) => string;
  labelEvery?: number;
}) {
  const max = Math.max(1, ...data.map((item) => item.value));
  const chartHeight = height - 26;
  return (
    <div>
      <div className="flex items-end gap-1 sm:gap-2" style={{ height: chartHeight }}>
        {data.map((item, index) => {
          const percent = Math.max(2, Math.round((item.value / max) * 100));
          const title = `${item.label}: ${formatValue ? formatValue(item.value) : item.value}`;
          return (
            <div key={`${item.label}-${index}`} className="group relative flex h-full min-w-0 flex-1 items-end" title={title}>
              <div
                className="w-full rounded-t-md bg-gradient-to-t from-violet-700/70 via-fuchsia-500/80 to-fuchsia-300/90 transition duration-200 group-hover:brightness-125"
                style={{ height: `${percent}%` }}
              />
              <span className="pointer-events-none absolute -top-6 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-white/10 bg-ink-900 px-1.5 py-0.5 text-[10px] font-semibold text-white group-hover:block">
                {formatValue ? formatValue(item.value) : item.value}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1 sm:gap-2">
        {data.map((item, index) => (
          <span key={`label-${item.label}-${index}`} className="min-w-0 flex-1 truncate text-center text-[10px] text-white/35">
            {index % labelEvery === 0 ? item.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
