import { Database, Download, HardDriveDownload, Loader2, RefreshCw, Save, ShieldCheck, Upload } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useToast } from "../context/ToastProvider";
import { api } from "../lib/api";
import { formatBytes } from "../lib/format";
import type { SettingsPayload } from "../types";
import { useAsync } from "./useAsync";
import { ErrorNote, LoadingBlock, PageHead, Panel } from "./ui";

export function SettingsTab({ pin }: { pin: string }) {
  const { notify } = useToast();
  const { data, loading, error, reload } = useAsync(
    () => api.admin.settings(pin),
    [pin],
    null as SettingsPayload | null
  );
  const [storeName, setStoreName] = useState("");
  const [tagline, setTagline] = useState("");
  const [notice, setNotice] = useState("");
  const [lowStorage, setLowStorage] = useState("50");
  const [saving, setSaving] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const restoreInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!data) return;
    setStoreName(data.settings.store_name ?? "");
    setTagline(data.settings.store_tagline ?? "");
    setNotice(data.settings.kiosk_notice ?? "");
    setLowStorage(data.settings.low_storage_warning_gb ?? "50");
  }, [data]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const number = Number(lowStorage);
    if (!Number.isFinite(number) || number < 0) {
      notify("Low storage warning must be 0 or more GB.", "error");
      return;
    }
    setSaving(true);
    try {
      await api.admin.updateSettings(pin, {
        store_name: storeName.trim(),
        store_tagline: tagline.trim(),
        currency: "DZD",
        kiosk_notice: notice.trim(),
        low_storage_warning_gb: Math.round(number),
      });
      notify("Store settings saved.", "success");
      await reload(true);
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  const backup = async () => {
    setBackingUp(true);
    try {
      const filename = await api.admin.downloadBackup(pin);
      notify(`Backup downloaded: ${filename}`, "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBackingUp(false);
    }
  };

  const restore = async (file: File | null | undefined) => {
    if (!file) return;
    if (!window.confirm("Restore this backup? It is applied the next time GAMEHUB Store starts. The current database stays active until then.")) {
      if (restoreInput.current) restoreInput.current.value = "";
      return;
    }
    setRestoring(true);
    setRestoreMessage(null);
    try {
      const result = await api.admin.restore(pin, file);
      setRestoreMessage(result.message);
      notify("Backup saved for restore.", "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setRestoring(false);
      if (restoreInput.current) restoreInput.current.value = "";
    }
  };

  return (
    <div>
      <PageHead
        eyebrow="Store configuration"
        title="Settings"
        subtitle="Store name, kiosk notice, currency, low-storage warning, backup and restore."
        actions={
          <button type="button" onClick={() => void reload()} className="btn-sm">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </button>
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}

      {!data ? (
        loading ? <LoadingBlock label="Loading settings…" /> : null
      ) : (
        <div className="space-y-5">
          <form onSubmit={save} className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
            <Panel title="Store identity & kiosk">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="set-name">Store name</label>
                  <input id="set-name" value={storeName} onChange={(event) => setStoreName(event.target.value)} maxLength={60} className="field-sm" required />
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="set-tagline">Slogan</label>
                  <input id="set-tagline" value={tagline} onChange={(event) => setTagline(event.target.value)} maxLength={120} className="field-sm" placeholder="YOUR GAME. YOUR WORLD." />
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="set-notice">Kiosk welcome note</label>
                  <textarea id="set-notice" value={notice} onChange={(event) => setNotice(event.target.value)} maxLength={300} rows={3} className="field-area !py-3 text-sm" placeholder="Short note shown on the welcome screen" />
                </div>
                <div>
                  <label className="label" htmlFor="set-currency">Default currency</label>
                  <select id="set-currency" value="DZD" disabled className="field-sm opacity-70">
                    <option value="DZD" className="bg-ink-800">DZD — Algerian Dinar</option>
                  </select>
                  <p className="mt-1.5 text-xs text-white/35">All prices and payments use DZD.</p>
                </div>
                <div>
                  <label className="label" htmlFor="set-low">Low storage warning (GB)</label>
                  <input id="set-low" type="number" min={0} value={lowStorage} onChange={(event) => setLowStorage(event.target.value)} className="field-sm" />
                  <p className="mt-1.5 text-xs text-white/35">Threshold used by storage reports.</p>
                </div>
              </div>
              <button type="submit" disabled={saving} className="btn-primary mt-5 !min-h-[46px]">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
                Save settings
              </button>
            </Panel>

            <Panel title="Security & admin account">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10 text-emerald-200">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="text-xs leading-relaxed text-white/50">
                  <p className="font-display text-sm font-semibold text-white">Admin PIN</p>
                  <p className="mt-1.5">
                    The dashboard PIN is read from <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-fuchsia-200">ADMIN_PIN</code> in{" "}
                    <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-fuchsia-200">server/.env</code>. It is not stored in the database.
                  </p>
                  <p className="mt-2">
                    Change it before you use the public tunnel or LAN access, then restart GAMEHUB. After 8 wrong attempts, a visitor
                    address is blocked for 10 minutes.
                  </p>
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-3 text-xs text-white/45">
                <p>Session storage: current browser tab only. Use “Lock dashboard” to end it.</p>
                <p className="mt-1">Customer pages never expose admin routes, HDD paths or filesystem data.</p>
              </div>
            </Panel>
          </form>

          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="Backup & restore">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" onClick={() => void backup()} disabled={backingUp} className="btn-sm-accent !min-h-[42px]">
                    {backingUp ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
                    Download database backup
                  </button>
                  <label className="btn-sm !min-h-[42px] cursor-pointer">
                    {restoring ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                    Restore from backup (.db)
                    <input
                      ref={restoreInput}
                      type="file"
                      accept=".db,.sqlite,.sqlite3"
                      className="hidden"
                      onChange={(event) => void restore(event.target.files?.[0])}
                    />
                  </label>
                </div>
                <p className="text-xs leading-relaxed text-white/45">
                  Backup downloads the live SQLite database file. Uploaded covers are stored separately in{" "}
                  <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-fuchsia-200">{data.info.uploads_dir}</code> —
                  copy that folder too if you uploaded artwork.
                </p>
                <p className="text-xs leading-relaxed text-white/45">
                  A restored backup is saved beside the active database and applied the next time the server starts, so live orders are never interrupted.
                </p>
                {restoreMessage && (
                  <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-xs leading-relaxed text-emerald-100">
                    {restoreMessage}
                  </div>
                )}
              </div>
            </Panel>

            <Panel title="Database & application info">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/25 bg-fuchsia-500/10 text-fuchsia-200">
                  <Database className="h-5 w-5" aria-hidden="true" />
                </span>
                <dl className="grid w-full gap-2.5 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/35">App version</dt>
                    <dd className="font-semibold text-white/80">{data.info.version}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/35">Database</dt>
                    <dd className="font-semibold text-white/80">{data.info.database}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/35">File size</dt>
                    <dd className="font-semibold text-white/80">{formatBytes(data.info.database_size_bytes)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="shrink-0 text-white/35">File path</dt>
                    <dd className="min-w-0 break-all text-right font-mono text-[11px] text-white/60">{data.info.database_path}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/35">Records</dt>
                    <dd className="font-semibold text-white/80">
                      {data.info.games} games · {data.info.orders} orders · {data.info.drives} drives · {data.info.pkg_files} PKG files
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/35">Currency</dt>
                    <dd className="font-semibold text-white/80">{data.info.currency}</dd>
                  </div>
                </dl>
              </div>
              <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-white/35">
                <HardDriveDownload className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fuchsia-300/70" aria-hidden="true" />
                To reset to a fresh shop: stop GAMEHUB, delete the database file and the uploaded covers, then start again. The catalogue starts empty and the default PS4 stations are created again.
              </p>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
