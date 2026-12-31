import { CheckCircle2, FileArchive, FolderOpen, Loader2, Pencil, Plus, RefreshCw, Search, Star, Trash2, Upload, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { GameCover } from "../components/GameCover";
import { useToast } from "../context/ToastProvider";
import { api } from "../lib/api";
import { availabilityLabel, availabilityTone, formatBytes, formatDateTime, formatDzd, formatGb } from "../lib/format";
import { GENRES, type Game, type GameFile, type PkgShare, type PriceHistoryRow } from "../types";
import { PkgPickerModal, type PkgPick } from "./PkgPickerModal";
import { useAsync } from "./useAsync";
import { Badge, EmptyNote, ErrorNote, LoadingBlock, PageHead, Panel } from "./ui";

type FormState = {
  title: string;
  genre: string;
  tagline: string;
  description: string;
  developer: string;
  players: string;
  release_year: string;
  rating: string;
  file_size_gb: string;
  cover_url: string;
  availability: string;
  featured: boolean;
  approved: boolean;
  identification_status: string;
  regular_price: string;
  promotional_price: string;
  pkg_url: string;
  compatibility: string;
};

function initialForm(game: Game | null): FormState {
  return {
    title: game?.title ?? "",
    genre: game?.genre ?? "Action",
    tagline: game?.tagline ?? "",
    description: game?.description ?? "",
    developer: game?.developer ?? "",
    players: game?.players ?? "1 player",
    release_year: game?.release_year != null ? String(game.release_year) : "",
    rating: String(game?.rating ?? 0),
    file_size_gb: game?.file_size_gb != null ? String(game.file_size_gb) : "",
    cover_url: game?.cover_url ?? "",
    availability: game?.availability ?? "available",
    featured: game?.featured ?? false,
    approved: game?.approved ?? true,
    identification_status: game?.identification_status ?? "confirmed",
    regular_price: String(game?.regular_price ?? 0),
    promotional_price: game?.promotional_price != null ? String(game.promotional_price) : "",
    pkg_url: game?.pkg_url ?? "",
    compatibility: game?.compatibility ?? "PlayStation 4 · Firmware 12.02",
  };
}

function GameFormModal({
  pin,
  game,
  onClose,
  onSaved,
}: {
  pin: string;
  game: Game | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [form, setForm] = useState<FormState>(() => initialForm(game));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [history, setHistory] = useState<PriceHistoryRow[]>([]);
  const [copies, setCopies] = useState<GameFile[]>([]);
  const [shares, setShares] = useState<PkgShare[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pendingPkg, setPendingPkg] = useState<PkgPick | null>(null);
  const [shareBusy, setShareBusy] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.classList.add("is-locked");
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("is-locked");
    };
  }, [onClose]);

  useEffect(() => {
    if (!game) return;
    api.games.priceHistory(pin, game.id).then(setHistory).catch(() => setHistory([]));
    api.storage.gameFiles(pin, game.id).then(setCopies).catch(() => setCopies([]));
    api.pkg.shares(pin, game.id).then(setShares).catch(() => setShares([]));
  }, [pin, game]);

  const choosePkg = async (file: PkgPick) => {
    setPickerOpen(false);
    if (!game) {
      setPendingPkg(file);
      notify(`“${file.filename}” will be linked when you save this game.`, "info");
      return;
    }
    setShareBusy(true);
    try {
      await api.pkg.addShare(pin, file.file_path, game.id);
      const list = await api.pkg.shares(pin, game.id);
      setShares(list);
      // Drop a dead link left by the old GAMEHUB web sharing method.
      if (list.some((entry) => form.pkg_url.includes(`/pkg/${entry.token}/`))) {
        set("pkg_url", "");
      }
      notify(`“${file.filename}” added. GAMEHUB uploads it to the PS4 over FTP when you press “Send PKG to PS4”.`, "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setShareBusy(false);
    }
  };

  const removeShare = async (share: PkgShare) => {
    if (shareBusy) return;
    setShareBusy(true);
    try {
      await api.pkg.removeShare(pin, share.id);
      const list = game ? await api.pkg.shares(pin, game.id) : [];
      setShares(list);
      if (form.pkg_url.includes(`/pkg/${share.token}/`)) {
        set("pkg_url", list.some((entry) => form.pkg_url.includes(`/pkg/${entry.token}/`)) ? form.pkg_url : "");
      }
      notify(`“${share.filename}” removed. The file on disk was not changed.`, "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setShareBusy(false);
    }
  };

  const upload = async (file: File | null | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const result = await api.admin.uploadCover(pin, file);
      set("cover_url", result.url);
      notify("Cover artwork uploaded.", "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setUploading(false);
    }
  };

  const makePreferred = async (file: GameFile) => {
    try {
      await api.storage.setPreferred(pin, file.id);
      setCopies((list) => list.map((entry) => ({ ...entry, preferred: entry.id === file.id })));
      notify("Preferred source copy updated.", "success");
    } catch (err) {
      notify((err as Error).message, "error");
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    const title = form.title.trim();
    if (!title) {
      setError("Title is required.");
      return;
    }
    const regular = Math.round(Number(form.regular_price) || 0);
    if (!Number.isFinite(regular) || regular < 0) {
      setError("Regular price must be 0 or a positive number of dinars.");
      return;
    }
    let promo: number | null = null;
    if (form.promotional_price.trim() !== "") {
      promo = Math.round(Number(form.promotional_price));
      if (!Number.isFinite(promo) || promo <= 0) {
        setError("Promotional price must be greater than 0, or leave it empty.");
        return;
      }
      if (regular > 0 && promo > regular) {
        setError("Promotional price cannot be higher than the regular price.");
        return;
      }
    }
    const size = form.file_size_gb.trim() === "" ? null : Number(form.file_size_gb);
    if (size !== null && (!Number.isFinite(size) || size < 0)) {
      setError("File size must be 0 or more GB, or empty.");
      return;
    }
    const year = form.release_year.trim() === "" ? null : Number(form.release_year);
    if (year !== null && (!Number.isInteger(year) || year < 1990 || year > 2100)) {
      setError("Release year must be between 1990 and 2100, or empty.");
      return;
    }
    const rating = Math.min(5, Math.max(0, Number(form.rating) || 0));

    const payload = {
      title,
      genre: form.genre,
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      developer: form.developer.trim(),
      players: form.players.trim(),
      release_year: year,
      rating,
      file_size_gb: size,
      cover_url: form.cover_url.trim(),
      availability: form.availability,
      featured: form.featured,
      approved: form.approved,
      identification_status: form.identification_status,
      regular_price: regular,
      promotional_price: promo,
      pkg_url: form.pkg_url.trim(),
      compatibility: form.compatibility.trim() || "PlayStation 4 · Firmware 12.02",
    };

    setSaving(true);
    try {
      if (game) {
        await api.games.update(pin, game.id, payload);
        notify(`“${title}” updated.`, "success");
      } else {
        const created = await api.games.create(pin, payload);
        if (pendingPkg) {
          try {
            await api.pkg.addShare(pin, pendingPkg.file_path, created.id);
            notify(`“${title}” added and “${pendingPkg.filename}” is linked for FTP sending to the PS4.`, "success");
          } catch (err) {
            notify(`“${title}” added, but the PKG file was not linked: ${(err as Error).message}`, "error");
          }
        } else {
          notify(`“${title}” added to the catalogue.`, "success");
        }
      }
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <div
      className="fixed inset-0 z-[140] overflow-y-auto bg-black/75 p-4 backdrop-blur-md sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={game ? `Edit ${game.title}` : "Add game"}
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        onClick={(event) => event.stopPropagation()}
        className="mx-auto my-2 w-full max-w-3xl rounded-2xl border border-white/10 bg-ink-850/97 shadow-card"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 rounded-t-2xl border-b border-white/[0.07] bg-ink-850/95 px-5 py-4 backdrop-blur sm:px-6">
          <div>
            <p className="text-xs font-medium text-fuchsia-200">{game ? "Edit catalogue entry" : "New catalogue entry"}</p>
            <h2 className="mt-1 font-display text-xl font-extrabold tracking-[-0.02em] text-white">
              {game ? game.title : "Add a game"}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/60 transition hover:text-white" aria-label="Close form">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-5 sm:px-6">
          {error && <div className="rounded-2xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</div>}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="gf-title">Title</label>
              <input id="gf-title" value={form.title} onChange={(event) => set("title", event.target.value)} maxLength={80} className="field-sm" placeholder="Game title" required />
            </div>
            <div>
              <label className="label" htmlFor="gf-genre">Genre</label>
              <select id="gf-genre" value={form.genre} onChange={(event) => set("genre", event.target.value)} className="field-sm">
                {GENRES.map((genre) => (
                  <option key={genre} value={genre} className="bg-ink-800">{genre}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="gf-tagline">Tagline</label>
              <input id="gf-tagline" value={form.tagline} onChange={(event) => set("tagline", event.target.value)} maxLength={160} className="field-sm" placeholder="One short line for the card" />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="gf-desc">Description</label>
              <textarea id="gf-desc" value={form.description} onChange={(event) => set("description", event.target.value)} maxLength={1500} rows={3} className="field-area !py-3 text-sm" placeholder="What is this game about?" />
            </div>
          </div>

          <Panel title="Pricing · DZD" className="!bg-white/[0.02]">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="gf-regular">Regular price (DZD)</label>
                <input id="gf-regular" type="number" min={0} step={50} inputMode="numeric" value={form.regular_price} onChange={(event) => set("regular_price", event.target.value)} className="field-sm" placeholder="0 = price at counter" />
              </div>
              <div>
                <label className="label" htmlFor="gf-promo">Promotional price (DZD)</label>
                <input id="gf-promo" type="number" min={0} step={50} inputMode="numeric" value={form.promotional_price} onChange={(event) => set("promotional_price", event.target.value)} className="field-sm" placeholder="Empty = no promotion" />
              </div>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-white/35">
              Prices are whole Algerian dinars. Leave the regular price at 0 to show “Price at counter”. Every price change is saved in the price history.
            </p>
            {history.length > 0 && (
              <div className="mt-4 border-t border-white/[0.07] pt-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">Price history</p>
                <ul className="mt-2 space-y-1.5 text-xs text-white/55">
                  {history.slice(0, 6).map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {formatDzd(row.old_regular_price)}
                        {row.old_promotional_price ? ` (promo ${formatDzd(row.old_promotional_price)})` : ""} →{" "}
                        {formatDzd(row.new_regular_price)}
                        {row.new_promotional_price ? ` (promo ${formatDzd(row.new_promotional_price)})` : ""}
                      </span>
                      <span className="text-white/30">{formatDateTime(row.created_at)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="gf-size">File size (GB)</label>
              <input id="gf-size" type="number" min={0} step={0.1} value={form.file_size_gb} onChange={(event) => set("file_size_gb", event.target.value)} className="field-sm" placeholder="Example: 42.5" />
            </div>
            <div>
              <label className="label" htmlFor="gf-availability">Availability</label>
              <select id="gf-availability" value={form.availability} onChange={(event) => set("availability", event.target.value)} className="field-sm">
                <option value="available" className="bg-ink-800">Available</option>
                <option value="limited" className="bg-ink-800">Limited copies</option>
                <option value="unavailable" className="bg-ink-800">Unavailable</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="gf-dev">Developer</label>
              <input id="gf-dev" value={form.developer} onChange={(event) => set("developer", event.target.value)} maxLength={80} className="field-sm" placeholder="Studio name" />
            </div>
            <div>
              <label className="label" htmlFor="gf-players">Players</label>
              <input id="gf-players" value={form.players} onChange={(event) => set("players", event.target.value)} maxLength={40} className="field-sm" placeholder="1 player" />
            </div>
            <div>
              <label className="label" htmlFor="gf-year">Release year</label>
              <input id="gf-year" type="number" min={1990} max={2100} value={form.release_year} onChange={(event) => set("release_year", event.target.value)} className="field-sm" placeholder="2026" />
            </div>
            <div>
              <label className="label" htmlFor="gf-rating">Rating (0–5)</label>
              <input id="gf-rating" type="number" min={0} max={5} step={0.1} value={form.rating} onChange={(event) => set("rating", event.target.value)} className="field-sm" />
            </div>
            <div>
              <label className="label" htmlFor="gf-idstatus">Identification</label>
              <select id="gf-idstatus" value={form.identification_status} onChange={(event) => set("identification_status", event.target.value)} className="field-sm">
                <option value="confirmed" className="bg-ink-800">Confirmed by staff</option>
                <option value="needs_identification" className="bg-ink-800">Needs identification</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="gf-compat">Compatibility</label>
              <input id="gf-compat" value={form.compatibility} onChange={(event) => set("compatibility", event.target.value)} maxLength={120} className="field-sm" />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
            <div>
              <p className="label">Cover preview</p>
              <GameCover title={form.title || "New game"} coverUrl={form.cover_url} genre={form.genre} className="aspect-[3/4] w-full" rounded="rounded-2xl" />
            </div>
            <div className="space-y-3">
              <div>
                <label className="label" htmlFor="gf-cover">Cover image URL or upload</label>
                <input id="gf-cover" value={form.cover_url} onChange={(event) => set("cover_url", event.target.value)} maxLength={500} className="field-sm" placeholder="/uploads/cover-… or an image URL" />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="btn-sm cursor-pointer">
                  {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Upload className="h-3.5 w-3.5" aria-hidden="true" />}
                  {uploading ? "Uploading…" : "Upload JPG / PNG / WebP"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void upload(event.target.files?.[0])} />
                </label>
                {form.cover_url && (
                  <button type="button" onClick={() => set("cover_url", "")} className="text-xs font-semibold text-white/40 hover:text-rose-200">
                    Remove cover
                  </button>
                )}
              </div>
              <p className="text-xs leading-relaxed text-white/35">
                Maximum 5 MB. Only upload artwork you have the right to use. Titles without a cover show a generated placeholder.
              </p>
            </div>
          </div>

          <div>
            <label className="label" htmlFor="gf-pkg">PKG files for the PS4 (FTP method · port 2121)</label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="gf-pkg"
                value={form.pkg_url}
                onChange={(event) => set("pkg_url", event.target.value)}
                maxLength={1000}
                className="field-sm min-w-0 flex-1 font-mono !text-xs"
                placeholder="Optional web link for reference (not used for FTP sending)"
              />
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                disabled={shareBusy}
                className="btn-sm-accent shrink-0 !min-h-[42px]"
              >
                {shareBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <FolderOpen className="h-4 w-4" aria-hidden="true" />}
                Add PKG file
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-white/40">
              Press “Add PKG file” and choose a .pkg file you legally own on this PC. When you press “Send PKG to PS4” in Orders, GAMEHUB uploads the added files to the console's GoldHEN FTP server (port 2121) into /data/pkg. The web link above is optional and kept for reference only.
            </p>
            {(shares.length > 0 || pendingPkg) && (
              <ul className="mt-3 space-y-2">
                {shares.map((share) => (
                  <li key={share.id} className="flex items-center justify-between gap-3 rounded-xl border border-fuchsia-400/20 bg-fuchsia-500/[0.06] px-3.5 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileArchive className="h-4 w-4 shrink-0 text-fuchsia-200" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="break-all text-sm font-semibold text-white">{share.filename}</p>
                        <p className={`mt-0.5 text-xs ${share.exists ? "text-emerald-200/80" : "text-rose-200"}`}>
                          {formatBytes(share.file_size_bytes)} ·{" "}
                          {share.exists ? "Ready · sent by FTP to /data/pkg on the PS4" : "File not found on this PC. Add it again."}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeShare(share)}
                      disabled={shareBusy}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/55 transition hover:border-rose-400/30 hover:text-rose-200"
                      aria-label={`Remove ${share.filename} from the game`}
                      title="Remove from the game (the file on disk is not deleted)"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
                {pendingPkg && (
                  <li className="flex items-center justify-between gap-3 rounded-xl border border-fuchsia-400/20 bg-fuchsia-500/[0.06] px-3.5 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileArchive className="h-4 w-4 shrink-0 text-fuchsia-200" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="break-all text-sm font-semibold text-white">{pendingPkg.filename}</p>
                        <p className="mt-0.5 text-xs text-fuchsia-200/80">
                          {formatBytes(pendingPkg.size_bytes)} · Will be linked when you save this game
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingPkg(null)}
                      disabled={shareBusy}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/55 transition hover:border-rose-400/30 hover:text-rose-200"
                      aria-label={`Remove ${pendingPkg.filename}`}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap gap-5 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3.5">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-white/75">
              <input type="checkbox" checked={form.featured} onChange={(event) => set("featured", event.target.checked)} className="h-4 w-4 accent-fuchsia-500" />
              Featured on the home page
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-white/75">
              <input type="checkbox" checked={form.approved} onChange={(event) => set("approved", event.target.checked)} className="h-4 w-4 accent-fuchsia-500" />
              Approved for customer display
            </label>
          </div>

          {game && copies.length > 0 && (
            <Panel title="Physical PKG copies">
              <ul className="space-y-2">
                {copies.map((file) => (
                  <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{file.filename}</p>
                      <p className="text-xs text-white/40">
                        {file.drive?.name ?? `Drive #${file.storage_drive_id}`} · {formatGb(file.file_size_gb)} · {file.availability_status}
                      </p>
                    </div>
                    {file.preferred ? (
                      <Badge className="border-fuchsia-400/30 bg-fuchsia-500/10 text-fuchsia-200"><Star className="h-3 w-3 fill-current" aria-hidden="true" /> Preferred copy</Badge>
                    ) : (
                      <button type="button" onClick={() => void makePreferred(file)} className="btn-sm !min-h-[34px]">Use as preferred</button>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2.5 rounded-b-[26px] border-t border-white/[0.07] bg-ink-850/95 px-5 py-4 backdrop-blur sm:px-6">
          <button type="button" onClick={onClose} className="btn-secondary !min-h-[46px]">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary !min-h-[46px]">
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {game ? "Save changes" : "Add game"}
          </button>
        </div>
      </form>
    </div>
    {pickerOpen && (
      <PkgPickerModal
        pin={pin}
        onPick={(file) => void choosePkg(file)}
        onClose={() => setPickerOpen(false)}
      />
    )}
    </>
  );
}

export function CatalogueTab({ pin }: { pin: string }) {
  const { notify } = useToast();
  const { data: games, loading, error, reload } = useAsync(
    () => api.games.list({ scope: "admin", sort: "title" }),
    [pin],
    [] as Game[]
  );
  const [search, setSearch] = useState("");
  const [onlyNeedsId, setOnlyNeedsId] = useState(false);
  const [editing, setEditing] = useState<Game | "new" | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return games.filter((game) => {
      if (onlyNeedsId && game.identification_status !== "needs_identification") return false;
      if (!term) return true;
      return (
        game.title.toLowerCase().includes(term) ||
        game.genre.toLowerCase().includes(term) ||
        game.developer.toLowerCase().includes(term)
      );
    });
  }, [games, search, onlyNeedsId]);

  const needsIdCount = games.filter((game) => game.identification_status === "needs_identification").length;

  const toggleApproved = async (game: Game) => {
    setBusyId(game.id);
    try {
      await api.games.update(pin, game.id, { approved: !game.approved });
      await reload(true);
      notify(`“${game.title}” ${game.approved ? "hidden from" : "shown in"} the storefront.`, "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (game: Game) => {
    if (!window.confirm(`Remove “${game.title}” from the catalogue? Existing orders keep a snapshot.`)) return;
    setBusyId(game.id);
    try {
      await api.games.remove(pin, game.id);
      await reload(true);
      notify(`“${game.title}” removed.`, "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PageHead
        eyebrow="Unified game library & pricing"
        title="Catalogue & pricing"
        subtitle="Manage titles, covers, DZD prices, promotions, customer approval and PKG links. Scanned games stay hidden until you confirm them."
        actions={
          <>
            <button type="button" onClick={() => void reload()} className="btn-sm">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
            </button>
            <button type="button" onClick={() => setEditing("new")} className="btn-sm-accent !min-h-[38px]">
              <Plus className="h-4 w-4" aria-hidden="true" /> Add game
            </button>
          </>
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}

      <Panel>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" aria-hidden="true" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search catalogue" className="field-sm !pl-10" aria-label="Search catalogue" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setOnlyNeedsId((value) => !value)} className={`chip-sm ${onlyNeedsId ? "chip-active" : ""}`}>
              Needs identification {needsIdCount > 0 ? `(${needsIdCount})` : ""}
            </button>
            <span className="text-xs text-white/35">{visible.length} of {games.length} titles</span>
          </div>
        </div>

        {loading && games.length === 0 ? (
          <LoadingBlock label="Loading catalogue…" />
        ) : visible.length === 0 ? (
          <EmptyNote title="No matching titles" copy="Change the search or add a new catalogue entry." />
        ) : (
          <div className="-mx-1 overflow-x-auto">
            <table className="data-table min-w-[900px]">
              <thead>
                <tr>
                  <th>Game</th>
                  <th>Genre</th>
                  <th>Price (DZD)</th>
                  <th>Availability</th>
                  <th>Storefront</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((game) => (
                  <tr key={game.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <GameCover title={game.title} coverUrl={game.cover_url} genre={game.genre} className="h-16 w-12 shrink-0" rounded="rounded-lg" />
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-1.5 font-semibold text-white">
                            {game.title}
                            {game.featured && <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-label="Featured" />}
                            {game.identification_status === "needs_identification" && (
                              <Badge className="border-amber-400/30 bg-amber-500/10 text-amber-200">Needs ID</Badge>
                            )}
                          </p>
                          <p className="mt-0.5 text-xs text-white/35">
                            {game.developer || "—"} · {game.file_size_gb != null ? formatGb(game.file_size_gb) : "size not set"}
                            {game.pkg_url ? " · PKG link set" : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap">{game.genre}</td>
                    <td className="whitespace-nowrap">
                      {game.final_price > 0 ? (
                        <div>
                          <p className="font-semibold text-white">{formatDzd(game.final_price)}</p>
                          {game.price_status === "promotion" && game.regular_price > game.final_price && (
                            <p className="text-xs text-white/35 line-through">{formatDzd(game.regular_price)}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-white/40">At counter</span>
                      )}
                    </td>
                    <td>
                      <Badge className={availabilityTone(game.availability)}>{availabilityLabel(game.availability)}</Badge>
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => void toggleApproved(game)}
                        disabled={busyId === game.id}
                        className={`chip-sm !min-h-[32px] ${game.approved ? "!border-emerald-400/30 !bg-emerald-500/10 !text-emerald-200" : "!border-white/10 !text-white/45"}`}
                      >
                        {game.approved ? "Approved" : "Hidden"}
                      </button>
                    </td>
                    <td>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setEditing(game)} className="btn-sm !min-h-[36px] !px-3" aria-label={`Edit ${game.title}`}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                        </button>
                        <button type="button" onClick={() => void remove(game)} disabled={busyId === game.id} className="btn-sm-danger !min-h-[36px] !px-3" aria-label={`Delete ${game.title}`}>
                          {busyId === game.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-white/35">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300/70" aria-hidden="true" />
          Customer pages show only approved titles that are not marked unavailable. Orders store a price snapshot, so changing a price later never edits old orders.
        </p>
      </Panel>

      {editing !== null && (
        <GameFormModal
          pin={pin}
          game={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => void reload(true)}
        />
      )}
    </div>
  );
}
