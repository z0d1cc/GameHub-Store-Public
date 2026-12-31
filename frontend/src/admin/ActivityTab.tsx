import { History, RefreshCw } from "lucide-react";
import { api } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { Activity } from "../types";
import { useAsync } from "./useAsync";
import { Badge, EmptyNote, ErrorNote, LoadingBlock, PageHead, Panel } from "./ui";

const KIND_TONES: Record<string, string> = {
  order: "border-fuchsia-400/30 bg-fuchsia-500/10 text-fuchsia-200",
  catalogue: "border-violet-400/30 bg-violet-500/10 text-violet-200",
  device: "border-sky-400/30 bg-sky-500/10 text-sky-200",
  storage: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200",
  integration: "border-amber-400/30 bg-amber-500/10 text-amber-200",
  system: "border-white/12 bg-white/[0.04] text-white/60",
};

export function ActivityTab({ pin }: { pin: string }) {
  const { data: items, loading, error, reload } = useAsync(
    () => api.admin.activity(pin, 150),
    [pin],
    [] as Activity[]
  );

  return (
    <div>
      <PageHead
        eyebrow="Audit trail"
        title="Activity history"
        subtitle="Orders, catalogue edits, price changes, storage scans, device events and integration steps are all recorded here."
        actions={
          <button type="button" onClick={() => void reload()} className="btn-sm">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </button>
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}

      <Panel title={`Latest events (${items.length})`}>
        {loading && items.length === 0 ? (
          <LoadingBlock label="Loading activity…" />
        ) : items.length === 0 ? (
          <EmptyNote icon={History} title="No activity yet" copy="Events are written as soon as staff or customers use the store." />
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {items.map((item) => (
              <li key={item.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  <Badge className={KIND_TONES[item.kind] ?? KIND_TONES.system}>{item.kind}</Badge>
                  <p className="min-w-0 text-sm leading-relaxed text-white/70">{item.message}</p>
                </div>
                <span className="shrink-0 pl-[calc(0.25rem+0px)] text-xs text-white/35 sm:pl-0">{formatDateTime(item.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
