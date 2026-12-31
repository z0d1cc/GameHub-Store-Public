import {
  ArrowUp,
  FileArchive,
  Folder,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { formatBytes } from "../lib/format";
import type { GameFile, PkgBrowseResult } from "../types";
import { EmptyNote, ErrorNote, LoadingBlock } from "./ui";

export interface PkgPick {
  file_path: string;
  filename: string;
  size_bytes: number;
}

/**
 * In-app file picker for PKG files. Staff choose a .pkg from the drive scanner
 * index or browse drives and folders of this PC. No terminal or file dialog
 * outside the app is needed.
 */
export function PkgPickerModal({
  pin,
  onPick,
  onClose,
}: {
  pin: string;
  onPick: (file: PkgPick) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"browse" | "indexed">("browse");
  const [data, setData] = useState<PkgBrowseResult | null>(null);
  const [browseLoading, setBrowseLoading] = useState(true);
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [indexed, setIndexed] = useState<GameFile[]>([]);
  const [indexedLoading, setIndexedLoading] = useState(true);
  const [indexedError, setIndexedError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const loadFolder = async (target?: string) => {
    setBrowseLoading(true);
    setBrowseError(null);
    try {
      setData(await api.pkg.browse(pin, target));
      setFilter("");
    } catch (err) {
      setBrowseError((err as Error).message);
    } finally {
      setBrowseLoading(false);
    }
  };

  const loadIndexed = async () => {
    setIndexedLoading(true);
    setIndexedError(null);
    try {
      setIndexed(await api.storage.gameFiles(pin));
    } catch (err) {
      setIndexedError((err as Error).message);
    } finally {
      setIndexedLoading(false);
    }
  };

  useEffect(() => {
    void loadFolder();
    void loadIndexed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const term = filter.trim().toLowerCase();

  const entries = useMemo(() => {
    const list = data?.entries ?? [];
    if (!term) return list;
    return list.filter((entry) => entry.name.toLowerCase().includes(term));
  }, [data, term]);

  const indexedFiles = useMemo(() => {
    if (!term) return indexed;
    return indexed.filter(
      (file) =>
        file.filename.toLowerCase().includes(term) ||
        (file.game_title ?? "").toLowerCase().includes(term)
    );
  }, [indexed, term]);

  const pick = (file_path: string, filename: string, size_bytes: number) => {
    onPick({ file_path, filename, size_bytes });
  };

  const headerLabel =
    data && data.path ? data.path : "This PC";

  return (
    <div
      className="fixed inset-0 z-[160] overflow-y-auto bg-black/80 p-4 backdrop-blur-md sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Add PKG file"
      onClick={onClose}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="mx-auto my-2 flex w-full max-w-2xl flex-col rounded-2xl border border-white/10 bg-ink-850/97 shadow-card"
      >
        <div className="flex items-center justify-between gap-3 rounded-t-2xl border-b border-white/[0.07] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-medium text-fuchsia-200">PKG files for the PS4 · FTP</p>
            <h2 className="mt-0.5 font-display text-xl font-extrabold tracking-[-0.02em] text-white">
              Add PKG file
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/60 transition hover:text-white"
            aria-label="Close PKG picker"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-5 pt-4 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setTab("browse");
              setFilter("");
            }}
            className={`chip-sm ${tab === "browse" ? "chip-active" : ""}`}
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" /> Browse this PC
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("indexed");
              setFilter("");
            }}
            className={`chip-sm ${tab === "indexed" ? "chip-active" : ""}`}
          >
            <HardDrive className="h-3.5 w-3.5" aria-hidden="true" /> From drive scanner
          </button>
        </div>

        <div className="px-5 py-4 sm:px-6">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35"
              aria-hidden="true"
            />
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder={tab === "browse" ? "Filter this folder" : "Filter scanned PKG files"}
              className="field-sm !pl-10"
              aria-label="Filter PKG files"
            />
          </div>

          {tab === "browse" ? (
            <div className="mt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 break-all font-mono text-[11px] text-white/45">
                  {headerLabel}
                </p>
                <div className="flex shrink-0 items-center gap-2">
                  {data?.parent && (
                    <button
                      type="button"
                      onClick={() => void loadFolder(data.parent ?? undefined)}
                      className="btn-sm !min-h-[32px] !px-3 !text-[11px]"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" /> Up
                    </button>
                  )}
                  {data?.path && (
                    <button
                      type="button"
                      onClick={() => void loadFolder()}
                      className="btn-sm !min-h-[32px] !px-3 !text-[11px]"
                    >
                      <HardDrive className="h-3.5 w-3.5" aria-hidden="true" /> Drives
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void loadFolder(data?.path || undefined)}
                    className="btn-sm !min-h-[32px] !px-3 !text-[11px]"
                    aria-label="Refresh folder"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {browseError && (
                <div className="mt-3">
                  <ErrorNote
                    message={browseError}
                    onRetry={() => void loadFolder(data?.path || undefined)}
                  />
                </div>
              )}

              {browseLoading ? (
                <LoadingBlock label="Reading folder…" />
              ) : (
                <>
                  {entries.length > 0 && (
                    <ul className="mt-3 max-h-[46vh] space-y-2 overflow-y-auto pr-1">
                      {entries.map((entry) =>
                        entry.kind === "pkg" ? (
                          <li key={entry.path}>
                            <button
                              type="button"
                              onClick={() =>
                                pick(entry.path, entry.name, entry.size_bytes ?? 0)
                              }
                              className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-left transition hover:border-fuchsia-400/35 hover:bg-fuchsia-500/[0.08]"
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <FileArchive
                                  className="h-4 w-4 shrink-0 text-fuchsia-200"
                                  aria-hidden="true"
                                />
                                <span className="min-w-0">
                                  <span className="block break-all text-sm font-semibold text-white">
                                    {entry.name}
                                  </span>
                                  <span className="block text-xs text-white/40">
                                    {formatBytes(entry.size_bytes)}
                                  </span>
                                </span>
                              </span>
                              <span className="btn-sm-accent !min-h-[32px] shrink-0 !px-3 !text-[11px]">
                                Use file
                              </span>
                            </button>
                          </li>
                        ) : (
                          <li key={entry.path}>
                            <button
                              type="button"
                              onClick={() => void loadFolder(entry.path)}
                              className="flex w-full items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 text-left transition hover:border-fuchsia-400/30 hover:bg-fuchsia-500/[0.06]"
                            >
                              {entry.kind === "drive" ? (
                                <HardDrive
                                  className="h-4 w-4 shrink-0 text-sky-200"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Folder
                                  className="h-4 w-4 shrink-0 text-amber-200/80"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="min-w-0 flex-1 truncate text-sm font-medium text-white/85">
                                {entry.name}
                              </span>
                            </button>
                          </li>
                        )
                      )}
                    </ul>
                  )}
                  {entries.length === 0 && (
                    <div className="mt-3">
                      <EmptyNote
                        icon={FolderOpen}
                        title={data?.path ? "Nothing here" : "No drives found"}
                        copy={
                          data?.path
                            ? "This folder has no .pkg files. Use Up to open another folder."
                            : "Open the drive where your legal PKG files are stored."
                        }
                      />
                    </div>
                  )}
                  {data?.truncated && (
                    <p className="mt-2 text-xs text-white/40">
                      This folder is large. Only the first 1000 items are shown. Use the filter or
                      a subfolder.
                    </p>
                  )}
                  {data?.path && entries.length > 0 && !entries.some((entry) => entry.kind === "pkg") && (
                    <p className="mt-2 text-xs text-white/40">
                      No .pkg files in this folder. Open a folder to find one.
                    </p>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="mt-3">
              {indexedError && (
                <ErrorNote message={indexedError} onRetry={() => void loadIndexed()} />
              )}
              {indexedLoading ? (
                <LoadingBlock label="Loading scanned PKG files…" />
              ) : indexedFiles.length === 0 ? (
                <EmptyNote
                  icon={HardDrive}
                  title="No indexed PKG files"
                  copy="Register a drive and run a scan in Storage, or use “Browse this PC” to open a folder directly."
                />
              ) : (
                <ul className="max-h-[46vh] space-y-2 overflow-y-auto pr-1">
                  {indexedFiles.map((file) => (
                    <li key={file.id}>
                      <button
                        type="button"
                        onClick={() => pick(file.file_path, file.filename, file.file_size_bytes)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-left transition hover:border-fuchsia-400/35 hover:bg-fuchsia-500/[0.08]"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <FileArchive
                            className="h-4 w-4 shrink-0 text-fuchsia-200"
                            aria-hidden="true"
                          />
                          <span className="min-w-0">
                            <span className="block break-all text-sm font-semibold text-white">
                              {file.filename}
                            </span>
                            <span className="block text-xs text-white/40">
                              {file.drive?.name ?? "Drive"} · {formatBytes(file.file_size_bytes)}
                              {file.game_title ? ` · ${file.game_title}` : ""}
                            </span>
                          </span>
                        </span>
                        <span className="btn-sm-accent !min-h-[32px] shrink-0 !px-3 !text-[11px]">
                          Use file
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="rounded-b-2xl border-t border-white/[0.07] px-5 py-4 text-xs leading-relaxed text-white/40 sm:px-6">
          GAMEHUB reads only the file you choose. When staff press “Send PKG to PS4”, the file is uploaded
          to the console's GoldHEN FTP server (port 2121) into /data/pkg. Files on this PC are never copied,
          changed or deleted. Use only files you legally own.
        </div>
      </div>
    </div>
  );
}
