import {
  AlertTriangle,
  CheckCircle2,
  FolderSearch,
  HardDrive,
  Loader2,
  PauseCircle,
  Play,
  RefreshCw,
  Star,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "../context/ToastProvider";
import { api } from "../lib/api";
import { formatDateTime, formatGb, formatStorageGb } from "../lib/format";
import type { DetectedDrive, GameFile, ScanJob, StorageDrive } from "../types";
import { useAsync } from "./useAsync";
import { Badge, EmptyNote, ErrorNote, LoadingBlock, PageHead, Panel } from "./ui";

const JOB_TONES: Record<string, string> = {
  scanning: "border-fuchsia-400/30 bg-fuchsia-500/10 text-fuchsia-200",
  done: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200",
  cancelled: "border-amber-400/30 bg-amber-500/10 text-amber-200",
  failed: "border-rose-400/30 bg-rose-500/10 text-rose-200",
};

export function StorageTab({ pin }: { pin: string }) {
  const { notify } = useToast();
  const drivesRes = useAsync(() => api.storage.drives(pin), [pin], [] as StorageDrive[]);
  const filesRes = useAsync(() => api.storage.gameFiles(pin), [pin], [] as GameFile[]);
  const [detected, setDetected] = useState<DetectedDrive[] | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [job, setJob] = useState<ScanJob | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [renameId, setRenameId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const drives = drivesRes.data;
  const files = filesRes.data;
  const scanning = job?.status === "scanning";

  useEffect(() => {
    api.storage
      .scanJobs(pin)
      .then((list) => {
        if (list.length > 0) setJob((current) => current ?? list[0]);
      })
      .catch(() => undefined);
  }, [pin]);

  useEffect(() => {
    if (!job || job.status !== "scanning") return;
    const id = job.id;
    const timer = window.setInterval(() => {
      api.storage
        .scanJob(pin, id)
        .then((next) => {
          setJob(next);
          if (next.status !== "scanning") {
            void drivesRes.reload(true);
            void filesRes.reload(true);
            if (next.status === "done") notify(`Scan finished: ${next.found_packages} PKG file(s) indexed.`, "success");
            else if (next.status === "cancelled") notify("Scan cancelled. Partial results are kept.", "info");
            else if (next.status === "failed") notify(next.errors[next.errors.length - 1] ?? "Scan failed.", "error");
          }
        })
        .catch(() => undefined);
    }, 900);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id, job?.status, pin]);

  const detect = async () => {
    setDetecting(true);
    try {
      setDetected(await api.storage.detected(pin));
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setDetecting(false);
    }
  };

  const register = async (drive: DetectedDrive) => {
    setBusy(`register-${drive.drive_letter}`);
    try {
      await api.storage.register(pin, { drive_letter: drive.drive_letter, custom_name: "" });
      notify(`Drive ${drive.drive_letter}: registered.`, "success");
      setDetected((list) => list?.map((entry) => (entry.drive_letter === drive.drive_letter ? { ...entry, registered: true } : entry)) ?? null);
      await drivesRes.reload(true);
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const rename = async (drive: StorageDrive) => {
    setBusy(`rename-${drive.id}`);
    try {
      await api.storage.rename(pin, drive.id, renameValue.trim());
      notify("Drive name saved.", "success");
      setRenameId(null);
      await drivesRes.reload(true);
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const removeDrive = async (drive: StorageDrive) => {
    if (!window.confirm(`Remove the registration for “${drive.display_name}”? Game records stay in the catalogue. Original files on the disk are never touched.`)) return;
    setBusy(`remove-${drive.id}`);
    try {
      await api.storage.remove(pin, drive.id);
      notify("Drive registration removed. Catalogue records were kept.", "success");
      await Promise.all([drivesRes.reload(true), filesRes.reload(true)]);
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const startScan = async (driveId?: number) => {
    setBusy("scan");
    try {
      const result = driveId ? await api.storage.scan(pin, driveId) : await api.storage.scanAll(pin);
      setJob(result.job);
      notify("PKG scan started.", "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const cancelScan = async () => {
    if (!job) return;
    setBusy("cancel");
    try {
      const result = await api.storage.cancelScan(pin, job.id);
      setJob(result.job);
      notify("Cancellation requested.", "info");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const makePreferred = async (file: GameFile) => {
    try {
      await api.storage.setPreferred(pin, file.id);
      notify("Preferred copy updated.", "success");
      await filesRes.reload(true);
    } catch (err) {
      notify((err as Error).message, "error");
    }
  };

  return (
    <div>
      <PageHead
        eyebrow="Multi-HDD manager & PKG scanner"
        title="Storage"
        subtitle="Register game HDDs, scan them for .pkg files, keep several physical copies of the same title, and track which drive is connected."
        actions={
          <>
            <button type="button" onClick={() => void detect()} disabled={detecting} className="btn-sm">
              {detecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <FolderSearch className="h-3.5 w-3.5" aria-hidden="true" />}
              Detect drives
            </button>
            <button type="button" onClick={() => void Promise.all([drivesRes.reload(), filesRes.reload()])} className="btn-sm">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
            </button>
            <button type="button" onClick={() => void startScan()} disabled={Boolean(busy) || scanning || drives.length === 0} className="btn-sm-accent !min-h-[38px]">
              {busy === "scan" || scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
              Scan all drives
            </button>
          </>
        }
      />

      {(drivesRes.error || filesRes.error) && (
        <div className="mb-4"><ErrorNote message={drivesRes.error || filesRes.error || ""} onRetry={() => void drivesRes.reload()} /></div>
      )}

      <div className="space-y-5">
        {detected !== null && (
          <Panel
            title="Detected drives on this PC"
            actions={<button type="button" onClick={() => setDetected(null)} className="text-xs font-semibold text-white/40 hover:text-white">Hide</button>}
          >
            {detected.length === 0 ? (
              <EmptyNote title="No local fixed drives detected" copy="Only Windows fixed disks (DriveType 3) are listed. Reconnect a drive or check that PowerShell is available on this PC." />
            ) : (
              <ul className="space-y-2.5">
                {detected.map((drive) => (
                  <li key={drive.drive_letter} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-fuchsia-400/25 bg-fuchsia-500/10 font-mono text-sm font-bold text-fuchsia-200">
                        {drive.drive_letter}:
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">{drive.volume_label || "No volume label"}</p>
                        <p className="text-xs text-white/40">
                          {formatStorageGb(drive.used_gb)} used of {formatStorageGb(drive.total_gb)} · {formatStorageGb(drive.free_gb)} free
                          {drive.volume_identity ? ` · ${drive.volume_identity}` : ""}
                        </p>
                      </div>
                    </div>
                    {drive.registered ? (
                      <Badge className="border-emerald-400/30 bg-emerald-500/10 text-emerald-200"><CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Registered</Badge>
                    ) : (
                      <button type="button" onClick={() => void register(drive)} disabled={busy === `register-${drive.drive_letter}`} className="btn-sm-accent !min-h-[36px]">
                        {busy === `register-${drive.drive_letter}` && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                        Register drive
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        <div>
          {drivesRes.loading && drives.length === 0 ? (
            <LoadingBlock label="Loading registered drives…" />
          ) : drives.length === 0 ? (
            <EmptyNote
              icon={HardDrive}
              title="No game HDDs registered yet"
              copy="Click “Detect drives”, pick the HDD that holds your PKG files and register it. You can register any number of drives over time."
            />
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {drives.map((drive) => {
                const total = drive.total_capacity_gb ?? 0;
                const used = Math.min(total, drive.used_capacity_gb ?? 0);
                const percent = total > 0 ? Math.round((used / total) * 100) : 0;
                const disconnected = drive.connection_status !== "connected";
                return (
                  <article key={drive.id} className={`rounded-2xl border p-4 shadow-inner-line sm:p-5 ${disconnected ? "border-amber-400/25 bg-amber-500/[0.04]" : "border-white/[0.07] bg-ink-850/80"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-fuchsia-400/25 bg-gradient-to-br from-violet-600/35 to-fuchsia-500/15 text-fuchsia-200">
                          <HardDrive className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="truncate font-display text-lg font-bold tracking-[-0.02em] text-white">{drive.display_name}</h3>
                          <p className="truncate text-xs text-white/40">
                            {drive.drive_letter !== "-" ? `Drive ${drive.drive_letter}:` : "Folder"} · {drive.volume_label || "no label"}
                            {drive.volume_identity && !drive.volume_identity.startsWith("path-") ? ` · ${drive.volume_identity}` : ""}
                          </p>
                        </div>
                      </div>
                      <Badge className={disconnected ? "border-amber-400/30 bg-amber-500/10 text-amber-200" : "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"}>
                        {disconnected ? "Disconnected" : "Connected"}
                      </Badge>
                    </div>

                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs text-white/45">
                        <span>{formatStorageGb(used)} used</span>
                        <span>{formatStorageGb(drive.free_capacity_gb)} free of {formatStorageGb(drive.total_capacity_gb)}</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.07]">
                        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-electric" style={{ width: `${Math.max(2, percent)}%` }} />
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2.5 text-xs">
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                        <p className="text-white/35">PKG files</p>
                        <p className="mt-0.5 font-display text-lg font-bold text-white">{drive.pkg_files}</p>
                      </div>
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                        <p className="text-white/35">Catalogue games</p>
                        <p className="mt-0.5 font-display text-lg font-bold text-white">{drive.catalog_games}</p>
                      </div>
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                        <p className="text-white/35">Last scan</p>
                        <p className="mt-1 text-[11px] font-semibold text-white/75">{drive.last_scan_at ? formatDateTime(drive.last_scan_at) : "Never"}</p>
                      </div>
                    </div>

                    {renameId === drive.id ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        <input
                          value={renameValue}
                          onChange={(event) => setRenameValue(event.target.value)}
                          maxLength={40}
                          placeholder="Example: GAME HDD 01"
                          className="field-sm min-w-0 flex-1"
                          aria-label="Drive name"
                        />
                        <button type="button" onClick={() => void rename(drive)} disabled={busy === `rename-${drive.id}`} className="btn-sm-accent !min-h-[42px]">Save name</button>
                        <button type="button" onClick={() => setRenameId(null)} className="btn-sm !min-h-[42px]">Cancel</button>
                      </div>
                    ) : (
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button type="button" onClick={() => void startScan(drive.id)} disabled={Boolean(busy) || scanning} className="btn-sm-accent !min-h-[38px]">
                          <Play className="h-3.5 w-3.5" aria-hidden="true" /> Scan this drive
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenameId(drive.id);
                            setRenameValue(drive.custom_name || drive.volume_label || "");
                          }}
                          className="btn-sm !min-h-[38px]"
                        >
                          Rename
                        </button>
                        <button type="button" onClick={() => void removeDrive(drive)} disabled={busy === `remove-${drive.id}`} className="btn-sm-danger !min-h-[38px]" title="Remove registration only. Game records and original files stay.">
                          {busy === `remove-${drive.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          Remove registration
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {job && (
          <Panel
            title="PKG scan"
            actions={
              <>
                <Badge className={JOB_TONES[job.status] ?? ""}>{job.status}</Badge>
                {scanning && (
                  <button type="button" onClick={() => void cancelScan()} disabled={busy === "cancel"} className="btn-sm-danger !min-h-[34px]">
                    <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" /> Cancel scan
                  </button>
                )}
              </>
            }
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-3">
                <p className="text-[11px] uppercase tracking-[0.14em] text-white/35">Entries scanned</p>
                <p className="mt-1 font-display text-xl font-bold text-white">{job.scanned_files}</p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-3">
                <p className="text-[11px] uppercase tracking-[0.14em] text-white/35">PKG files found</p>
                <p className="mt-1 font-display text-xl font-bold text-white">{job.found_packages}</p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-3">
                <p className="text-[11px] uppercase tracking-[0.14em] text-white/35">Started</p>
                <p className="mt-1.5 text-xs font-semibold text-white/75">{formatDateTime(job.started_at)}</p>
              </div>
            </div>
            {scanning && (
              <div className="mt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                  <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-aqua" />
                </div>
                <p className="mt-2 truncate font-mono text-[11px] text-white/35" title={job.current_path}>
                  {job.current_path ? `Reading: ${job.current_path}` : "Walking the drive…"}
                </p>
              </div>
            )}
            {job.errors.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-400/20 bg-amber-500/[0.07] px-3.5 py-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Scan notes ({job.errors.length})
                </p>
                <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-amber-100/70">
                  {job.errors.slice(0, 5).map((message, index) => (
                    <li key={index} className="break-all">{message}</li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>
        )}

        <Panel
          title={`Indexed PKG files (${files.length})`}
          actions={
            <span className="text-xs text-white/35">
              {files.length > 60 ? "Showing the first 60" : "From registered drives"}
            </span>
          }
        >
          {filesRes.loading && files.length === 0 ? (
            <LoadingBlock label="Loading PKG index…" />
          ) : files.length === 0 ? (
            <EmptyNote title="No PKG files indexed yet" copy="Register a drive and run a scan. Files with the .pkg extension are indexed by metadata only; contents are never read or changed." />
          ) : (
            <div className="-mx-1 overflow-x-auto">
              <table className="data-table min-w-[760px]">
                <thead>
                  <tr>
                    <th>File / game</th>
                    <th>Drive</th>
                    <th>Size</th>
                    <th>Status</th>
                    <th className="text-right">Preferred source</th>
                  </tr>
                </thead>
                <tbody>
                  {files.slice(0, 60).map((file) => (
                    <tr key={file.id}>
                      <td>
                        <p className="max-w-[320px] truncate font-semibold text-white" title={file.file_path}>{file.filename}</p>
                        <p className="mt-0.5 text-xs text-white/40">{file.game_title ?? (file.game_id ? `Game #${file.game_id}` : "Not linked to a game")}</p>
                      </td>
                      <td className="whitespace-nowrap text-xs">{file.drive?.name ?? `Drive #${file.storage_drive_id}`}</td>
                      <td className="whitespace-nowrap text-xs">{formatGb(file.file_size_gb) === "Size not set" ? formatGb(null) : formatGb(file.file_size_gb)}</td>
                      <td>
                        <Badge className={file.availability_status === "available" ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200" : "border-amber-400/25 bg-amber-500/10 text-amber-200"}>
                          {file.availability_status}
                        </Badge>
                      </td>
                      <td className="text-right">
                        {file.preferred ? (
                          <Badge className="border-fuchsia-400/30 bg-fuchsia-500/10 text-fuchsia-200"><Star className="h-3 w-3 fill-current" aria-hidden="true" /> Preferred</Badge>
                        ) : file.game_id ? (
                          <button type="button" onClick={() => void makePreferred(file)} className="btn-sm !min-h-[32px]">Make preferred</button>
                        ) : (
                          <span className="text-xs text-white/30">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-white/35">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300/70" aria-hidden="true" />
            The scanner reads file names, sizes and dates only. It never loads full PKG files into memory and never deletes or modifies files on the HDD. Use only PKG files you legally own.
          </p>
        </Panel>
      </div>
    </div>
  );
}
