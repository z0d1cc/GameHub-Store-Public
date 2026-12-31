import { ArrowRight, Gamepad2, Loader2, ShoppingBag, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GameCover } from "../components/GameCover";
import { PriceTag } from "../components/GameCard";
import { useSelection } from "../context/SelectionProvider";
import { useToast } from "../context/ToastProvider";
import { useGames } from "../hooks/useGames";
import { api } from "../lib/api";
import { formatDzd, formatGb } from "../lib/format";
import type { Order } from "../types";

export default function Selection() {
  const selection = useSelection();
  const { notify } = useToast();
  const navigate = useNavigate();
  const { games, loading, error, retry } = useGames({ sort: "title" });
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(games.map((game) => [game.id, game])), [games]);
  const items = selection.ids.map((id) => byId.get(id)).filter((game) => game !== undefined);

  useEffect(() => {
    if (loading || games.length === 0) return;
    selection.prune(new Set(games.map((game) => game.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, games]);

  const totals = useMemo(() => {
    const totalAmount = items.reduce((sum, game) => sum + game.final_price, 0);
    const sizes = items.map((game) => game.file_size_gb).filter((size): size is number => size !== null);
    const totalSize = sizes.length ? Math.round(sizes.reduce((a, b) => a + b, 0) * 10) / 10 : 0;
    const sizeComplete = items.length > 0 && sizes.length === items.length;
    const unavailable = items.filter((game) => game.availability === "unavailable" || !game.approved);
    return { totalAmount, totalSize, sizeComplete, unavailable };
  }, [items]);

  const submit = async () => {
    if (items.length === 0 || submitting) return;
    if (totals.unavailable.length > 0) {
      notify("Remove the unavailable titles from your list first.", "error");
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const order = await api.orders.create({
        customer_name: name.trim() || null,
        customer_phone: phone.trim() || null,
        note: note.trim() || null,
        items: items.map((game) => ({ game_id: game.id })),
      });
      selection.clear();
      navigate(`/order/${order.order_number}`, { state: { order } as { order: Order } });
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-8 sm:px-6 sm:pt-12 lg:px-10">
      <h1 className="font-display text-[34px] font-extrabold leading-none tracking-[-0.03em] text-white sm:text-[46px]">
        My list
      </h1>
      <p className="mt-3 text-sm text-white/60">Review your titles, then send the request to the counter.</p>

      {loading && items.length === 0 ? (
        <div className="mt-10 grid gap-6 lg:grid-cols-[1.4fr_0.9fr]">
          <div className="space-y-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="skeleton h-28 w-full rounded-3xl" />
            ))}
          </div>
          <div className="skeleton h-80 w-full rounded-3xl" />
        </div>
      ) : selection.ids.length === 0 ? (
        <div className="plate mt-10 p-10 text-center sm:p-14">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[16px] border border-fuchsia-400/25 bg-fuchsia-500/10 text-fuchsia-200 shadow-inner-line">
            <ShoppingBag className="h-7 w-7" aria-hidden="true" />
          </span>
          <h2 className="mt-5 font-display text-2xl font-extrabold tracking-[-0.02em] text-white">Your list is empty</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-white/60">
            Browse the library and add the titles you want to play. Tap “Add to list” on any cover.
          </p>
          <Link to="/games" className="btn-primary mt-6 inline-flex">
            <Gamepad2 className="h-5 w-5" aria-hidden="true" /> Browse games
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 pb-8 lg:grid-cols-[1.45fr_0.85fr]">
          <div className="space-y-3">
            {error && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
                {error}
                <button type="button" onClick={retry} className="btn-sm">Try again</button>
              </div>
            )}
            {items.map((game) => {
              const unavailable = game.availability === "unavailable" || !game.approved;
              return (
                <article key={game.id} className="flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-gradient-to-b from-ink-750/80 to-ink-850 p-3 shadow-plate sm:p-4">
                  <div className="shrink-0 overflow-hidden rounded-xl shadow-[0_10px_18px_-10px_rgba(0,0,0,0.9)]">
                    <GameCover title={game.title} coverUrl={game.cover_url} genre={game.genre} className="h-24 w-[72px] sm:h-28 sm:w-[84px]" rounded="rounded-xl" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-fuchsia-300/90">{game.genre}</p>
                    <Link to={`/games?genre=${encodeURIComponent(game.genre)}`} className="mt-1 block">
                      <h3 className="truncate font-display text-lg font-bold tracking-[-0.02em] text-white">{game.title}</h3>
                    </Link>
                    <p className="mt-1 text-xs text-white/60">{formatGb(game.file_size_gb)}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <PriceTag game={game} size="sm" />
                      {unavailable && (
                        <span className="rounded-full border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-200">
                          Unavailable — remove it
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => selection.remove(game.id)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/60 transition hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-200 active:translate-y-[1px]"
                    aria-label={`Remove ${game.title}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </article>
              );
            })}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Link to="/games" className="btn-ghost !min-h-[46px] !px-3 text-sm">
                <ArrowRight className="h-4 w-4 rotate-180" aria-hidden="true" /> Add more games
              </Link>
              <button
                type="button"
                onClick={() => {
                  selection.clear();
                  notify("Your list was cleared.");
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/40 transition hover:text-rose-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear list
              </button>
            </div>
          </div>

          <aside className="h-fit rounded-2xl border border-fuchsia-400/20 bg-gradient-to-b from-ink-750 to-ink-900 p-5 shadow-plate sm:p-6 lg:sticky lg:top-[92px]">
            <h2 className="font-display text-xl font-extrabold tracking-[-0.02em] text-white">Order summary</h2>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-white/60">Titles</dt>
                <dd className="font-semibold text-white">{items.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-white/60">Install size</dt>
                <dd className="font-semibold text-white">
                  {totals.totalSize > 0 ? `${formatGb(totals.totalSize)}${totals.sizeComplete ? "" : " +"}` : "Not set"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 border-t border-white/[0.08] pt-3.5">
                <dt className="text-white/60">Estimated total</dt>
                <dd className="text-right font-display text-2xl font-extrabold tracking-[-0.02em] text-white">
                  {totals.totalAmount > 0 ? formatDzd(totals.totalAmount) : "At counter"}
                </dd>
              </div>
            </dl>
            <p className="mt-2.5 text-xs leading-relaxed text-white/50">
              The estimate uses the current catalogue price. Staff confirm the final price and payment at the counter.
            </p>

            <div className="mt-5 space-y-3">
              <div>
                <label htmlFor="order-name" className="label">Your name (optional)</label>
                <input id="order-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="Example: Amine" className="field !h-[48px]" />
              </div>
              <div>
                <label htmlFor="order-phone" className="label">Phone (optional)</label>
                <input id="order-phone" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={30} inputMode="tel" placeholder="0555 00 00 00" className="field !h-[48px]" />
              </div>
              <div>
                <label htmlFor="order-note" className="label">Note for staff (optional)</label>
                <textarea id="order-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={300} rows={2} placeholder="Anything the counter should know" className="field-area !py-3 text-sm" />
              </div>
            </div>

            {submitError && (
              <div className="mt-4 rounded-2xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{submitError}</div>
            )}

            <button type="button" onClick={submit} disabled={submitting || items.length === 0} className="btn-primary mt-5 w-full">
              {submitting ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <ArrowRight className="h-5 w-5" aria-hidden="true" />}
              {submitting ? "Sending request…" : "Send request to counter"}
            </button>
            <p className="mt-3 text-center text-[11px] leading-relaxed text-white/50">
              This sends a request only. It does not start an installation or take payment.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
