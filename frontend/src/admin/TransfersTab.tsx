import { ArrowLeftRight, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "../context/ToastProvider";
import { api } from "../lib/api";
import { formatDateTime, transferStatusLabel } from "../lib/format";
import type { TransferRow } from "../types";
import { useAsync } from "./useAsync";
import { Badge, EmptyNote, ErrorNote, LoadingBlock, PageHead, Panel } from "./ui";

const JOB_TONES: Record<string, string> = {
  sent: "border-sky-400/30 bg-sky-500/10 text-sky-200",
  receiving: "border-fuchsia-400/30 bg-fuchsia-500/10 text-fuchsia-200",
  console_done: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200",
  failed: "border-rose-400/30 bg-rose-500/10 text-rose-200",
};

export function TransfersTab({ pin }: { pin: string }) {
  const { notify } = useToast();
  const { data: rows, loading, error, reload } = useAsync(
    () => api.admin.transfers(pin),
    [pin],
    [] as TransferRow[]
  );
  const [checkingId, setCheckingId] = useState<number | null>(null);

  const check = async (row: TransferRow) => {
    setCheckingId(row.id);
    try {
      const result = await api.orders.install(pin, row.order_id);
      notify(
        result.job?.message ?? "Progress updated.",
        result.job?.status === "failed" ? "error" : "info"
      );
      await reload(true);
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setCheckingId(null);
    }
  };

  // Refresh automatically while an upload is running.
  const hasActive = rows.some((row) => row.status === "sent" || row.status === "receiving");
  useEffect(() => {
    if (!hasActive) return;
    const timer = setInterval(() => void reload(true), 2500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasActive, pin]);

  return (
    <div>
      <PageHead
        eyebrow="FTP upload monitor"
        title="Transfers"
        subtitle="Every PKG upload sent to a modified PS4 over FTP (GoldHEN FTP server, port 2121). Progress is the upload from this PC; GAMEHUB never marks an install as confirmed."
        actions={
          <button type="button" onClick={() => void reload()} className="btn-sm">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </button>
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}

      <Panel className="mb-5 !border-fuchsia-400/15 !bg-fuchsia-500/[0.05]">
        <div className="flex items-start gap-3">
          <ArrowLeftRight className="mt-0.5 h-5 w-5 shrink-0 text-fuchsia-200" aria-hidden="true" />
          <div className="text-xs leading-relaxed text-white/55">
            <p className="font-display text-sm font-semibold text-white">What this page shows</p>
            <p className="mt-1.5">
              Each card is one upload task: order, console, IP, upload id, percentage uploaded and the last message.
              Files are uploaded to /data/pkg on the PS4 over FTP (port 2121). After the upload finishes, staff open GoldHEN →
              Debug Settings → Package Installer on the console (Package Source: Hdd or All) and install the package.
              “Upload complete” is not proof of installation — check the PS4, then move the order status by hand in Orders.
            </p>
            <p className="mt-1.5 text-white/40">Transfers are not available on unmodified consoles. Only PKG files you legally own, added in the Catalogue with “Add PKG file”, are uploaded.</p>
          </div>
        </div>
      </Panel>

      {loading && rows.length === 0 ? (
        <LoadingBlock label="Loading transfer history…" />
      ) : rows.length === 0 ? (
        <EmptyNote
          icon={ArrowLeftRight}
          title="No transfers yet"
          copy="Open an order, choose a PS4 station with an IP address and PKG files added in the Catalogue, then click “Send PKG to PS4”."
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {rows.map((row) => {
            const active = row.status === "sent" || row.status === "receiving";
            return (
              <article key={row.id} className="rounded-2xl border border-white/[0.07] bg-ink-850/80 p-4 shadow-inner-line sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-mono text-base font-semibold tracking-[0.08em] text-white">{row.order_number}</h3>
                      <Badge className={JOB_TONES[row.status] ?? ""}>{transferStatusLabel(row.status)}</Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-white/45">
                      {row.customer_name || "Walk-in customer"} · {row.device_name}
                      {row.device_ip ? ` · ${row.device_ip}:${row.ftp_port}` : " · no IP"}
                    </p>
                  </div>
                  <span className="font-display text-xl font-extrabold tracking-[-0.02em] text-white">{row.progress}%</span>
                </div>

                <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${row.status === "failed" ? "bg-rose-500" : "bg-gradient-to-r from-violet-500 via-fuchsia-500 to-aqua"}`}
                    style={{ width: `${Math.max(3, row.progress)}%` }}
                  />
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-white/50">{row.message || "No upload update yet."}</p>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3.5 text-[11px] text-white/35">
                  <span>
                    Upload #{row.id} · started {formatDateTime(row.created_at)}
                    {row.updated_at !== row.created_at ? ` · updated ${formatDateTime(row.updated_at)}` : ""}
                  </span>
                  {active && (
                    <button type="button" onClick={() => void check(row)} disabled={checkingId === row.id} className="btn-sm-accent !min-h-[34px]">
                      {checkingId === row.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                      Refresh
                    </button>
                  )}
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-white/35">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300/60" aria-hidden="true" />
                  Install confirmed by GAMEHUB: No — staff verify on the console.
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
