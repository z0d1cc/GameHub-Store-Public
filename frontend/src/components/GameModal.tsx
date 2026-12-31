import { Check, Plus, Star, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect } from "react";
import { useSelection } from "../context/SelectionProvider";
import { useToast } from "../context/ToastProvider";
import { availabilityLabel, formatGb } from "../lib/format";
import type { Game } from "../types";
import { GameCover } from "./GameCover";
import { PriceTag } from "./GameCard";

export function GameModal({ game, onClose }: { game: Game | null; onClose: () => void }) {
  const selection = useSelection();
  const { notify } = useToast();

  useEffect(() => {
    if (!game) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.classList.add("is-locked");
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("is-locked");
    };
  }, [game, onClose]);

  return (
    <AnimatePresence>
      {game && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[130] flex items-end justify-center bg-black/75 p-0 backdrop-blur-md sm:items-center sm:p-6"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={game.title}
        >
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            onClick={(event) => event.stopPropagation()}
            className="relative max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-t-2xl border border-white/10 bg-ink-850 shadow-card sm:rounded-2xl"
            style={{ backgroundImage: "linear-gradient(180deg, #191330 0%, #0f0c1b 60%)" }}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-[12px] border border-white/10 bg-ink-950/80 text-white/70 transition hover:border-white/25 hover:text-white active:translate-y-[1px]"
              aria-label="Close game details"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="grid gap-6 p-5 sm:grid-cols-[220px_1fr] sm:gap-8 sm:p-7">
              <div className="mx-auto w-full max-w-[220px]">
                <div className="rounded-[16px] border border-white/15 bg-ink-900 p-[5px] shadow-lift">
                  <GameCover title={game.title} coverUrl={game.cover_url} genre={game.genre} className="aspect-[3/4] w-full" rounded="rounded-[11px]" />
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 pr-12">
                  <span className="rounded-full border border-fuchsia-400/30 bg-fuchsia-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-fuchsia-200">
                    {game.genre}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-medium uppercase tracking-[0.08em] text-white/60">
                    {availabilityLabel(game.availability)}
                  </span>
                  {game.rating > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/25 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-200">
                      <Star className="h-3 w-3 fill-current" aria-hidden="true" /> {game.rating.toFixed(1)}
                    </span>
                  )}
                </div>

                <h2 className="mt-3 font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-white sm:text-[34px]">
                  {game.title}
                </h2>
                {game.tagline && <p className="mt-1.5 text-sm leading-relaxed text-white/60">{game.tagline}</p>}

                <div className="inset-well mt-5 flex flex-wrap items-end justify-between gap-4 p-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/50">Price</p>
                    <div className="mt-1">
                      <PriceTag game={game} />
                    </div>
                  </div>
                  <div className="text-right text-xs leading-relaxed text-white/60">
                    <p>{formatGb(game.file_size_gb)}</p>
                    <p>{game.players}</p>
                  </div>
                </div>

                <p className="mt-5 text-[15px] leading-relaxed text-white/70">{game.description || "No description was added for this title yet."}</p>

                <dl className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 shadow-inner-line">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/50">Developer</dt>
                    <dd className="mt-1 text-white/85">{game.developer || "—"}</dd>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 shadow-inner-line">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/50">Release</dt>
                    <dd className="mt-1 text-white/85">{game.release_year ?? "—"}</dd>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 shadow-inner-line">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/50">Compatibility</dt>
                    <dd className="mt-1 text-white/85">{game.compatibility}</dd>
                  </div>
                </dl>

                <div className="mt-6">
                  {selection.has(game.id) ? (
                    <button
                      type="button"
                      onClick={() => {
                        selection.remove(game.id);
                        notify(`${game.title} removed from your list.`);
                      }}
                      className="btn w-full border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 sm:w-auto"
                    >
                      <Check className="h-5 w-5" aria-hidden="true" /> In your list — tap to remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={game.availability === "unavailable"}
                      onClick={() => {
                        if (selection.add(game.id)) notify(`${game.title} added to your list.`, "success");
                        else notify("Your list is full (24 titles maximum).", "error");
                      }}
                      className="btn-primary w-full sm:w-auto"
                    >
                      <Plus className="h-5 w-5" aria-hidden="true" /> Add to my list
                    </button>
                  )}
                  <p className="mt-3 text-xs text-white/50">
                    Final price, availability and installation are confirmed by staff at the counter.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
