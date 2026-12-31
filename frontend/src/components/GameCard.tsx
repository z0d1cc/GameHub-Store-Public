import { Check, Plus, Star } from "lucide-react";
import { motion } from "framer-motion";
import { useSelection } from "../context/SelectionProvider";
import { useToast } from "../context/ToastProvider";
import { useTilt } from "../hooks/useTilt";
import { formatDzd, formatGb, priceLabel } from "../lib/format";
import type { Game } from "../types";
import { GameCover } from "./GameCover";

export function GameCard({
  game,
  index = 0,
  onOpen,
  view = "grid",
}: {
  game: Game;
  index?: number;
  onOpen?: (game: Game) => void;
  view?: "grid" | "list";
}) {
  const selection = useSelection();
  const { notify } = useToast();
  const tilt = useTilt(7);
  const inCart = selection.has(game.id);
  const unavailable = game.availability === "unavailable";

  const add = () => {
    if (unavailable) {
      notify("This title is not available right now.", "error");
      return;
    }
    if (inCart) {
      selection.remove(game.id);
      notify(`${game.title} removed from your list.`);
      return;
    }
    const added = selection.add(game.id);
    if (added) notify(`${game.title} added to your list.`, "success");
    else notify("Your list is full (24 titles maximum).", "error");
  };

  if (view === "list") {
    return (
      <motion.article
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: Math.min(index, 8) * 0.03 }}
        className="flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-gradient-to-b from-ink-750/80 to-ink-850 p-3 transition duration-200 hover:border-fuchsia-400/30 hover:shadow-plate sm:p-4"
      >
        <button type="button" onClick={() => onOpen?.(game)} className="shrink-0" aria-label={`Open ${game.title}`}>
          <div className="overflow-hidden rounded-xl shadow-[0_10px_18px_-10px_rgba(0,0,0,0.9)]">
            <GameCover title={game.title} coverUrl={game.cover_url} genre={game.genre} className="h-24 w-[72px] sm:h-28 sm:w-[84px]" rounded="rounded-xl" />
          </div>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-fuchsia-300/90">
            <span>{game.genre}</span>
            <span className="text-white/25">•</span>
            <span className="text-white/55">{formatGb(game.file_size_gb)}</span>
            {game.rating > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-200/90">
                <Star className="h-3 w-3 fill-current" aria-hidden="true" /> {game.rating.toFixed(1)}
              </span>
            )}
          </div>
          <button type="button" onClick={() => onOpen?.(game)} className="mt-1 block text-left">
            <h3 className="truncate font-display text-lg font-bold tracking-[-0.02em] text-white">{game.title}</h3>
          </button>
          <p className="mt-0.5 line-clamp-1 text-sm text-white/55">{game.tagline || game.developer}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <PriceTag game={game} />
            {unavailable && (
              <span className="rounded-full border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-200">
                Unavailable
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={add}
          disabled={unavailable}
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-35 ${inCart ? "border border-emerald-400/40 bg-emerald-500/15 text-emerald-200" : "btn-primary !min-h-0 !p-0"}`}
          aria-label={inCart ? `Remove ${game.title} from list` : `Add ${game.title} to list`}
        >
          {inCart ? <Check className="h-5 w-5" aria-hidden="true" /> : <Plus className="h-5 w-5" aria-hidden="true" />}
        </button>
      </motion.article>
    );
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, delay: Math.min(index, 8) * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className="scene h-full"
    >
      <div
        ref={tilt.ref}
        {...tilt.tiltProps}
        className="tilt-3d preserve-3d group relative flex h-full flex-col rounded-2xl border border-white/[0.08] p-3 shadow-plate transition-shadow duration-300 hover:border-fuchsia-400/30 hover:shadow-lift"
        style={{ backgroundImage: "linear-gradient(180deg, #171129 0%, #100c1d 100%)" }}
      >
        <span className="tilt-glare [transform:translateZ(30px)]" aria-hidden="true" />

        <button
          type="button"
          onClick={() => onOpen?.(game)}
          className="relative block w-full text-left"
          style={{ transform: "translateZ(28px)" }}
          aria-label={`Open ${game.title}`}
        >
          <div className="relative overflow-hidden rounded-[12px] shadow-[0_20px_32px_-18px_rgba(0,0,0,0.95)]">
            <GameCover
              title={game.title}
              coverUrl={game.cover_url}
              genre={game.genre}
              className="aspect-[3/4] w-full transition-transform duration-500 group-hover:scale-[1.04]"
              rounded="rounded-[12px]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(160deg,rgba(255,255,255,0.14)_0%,transparent_24%,transparent_76%,rgba(0,0,0,0.3)_100%)]"
            />
            <span className="absolute left-2.5 top-2.5 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-white/90">
              {game.genre}
            </span>
            {game.price_status === "promotion" && (
              <span className="absolute right-2.5 top-2.5 rounded-full bg-gradient-to-b from-fuchsia-400 to-fuchsia-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-white shadow-[0_3px_0_#4a0b55]">
                Promo
              </span>
            )}
            {unavailable && (
              <span className="absolute inset-x-3 bottom-3 rounded-lg border border-rose-400/25 bg-ink-950/90 px-3 py-2 text-center text-xs font-semibold text-rose-200">
                Not available right now
              </span>
            )}
          </div>
        </button>

        <div className="flex flex-1 flex-col px-1 pb-0.5 pt-4" style={{ transform: "translateZ(16px)" }}>
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-[0.1em] text-white/50">
            <span>{formatGb(game.file_size_gb)}</span>
            {game.rating > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-200/90">
                <Star className="h-3 w-3 fill-current" aria-hidden="true" /> {game.rating.toFixed(1)}
              </span>
            )}
          </div>
          <button type="button" onClick={() => onOpen?.(game)} className="mt-1.5 text-left">
            <h3 className="line-clamp-2 font-display text-[17px] font-bold leading-tight tracking-[-0.02em] text-white">
              {game.title}
            </h3>
          </button>
          <p className="mt-1 line-clamp-1 text-xs text-white/55">{game.tagline || game.developer}</p>

          <div className="mt-3 flex items-center justify-between gap-3">
            <PriceTag game={game} />
          </div>

          <button
            type="button"
            onClick={add}
            disabled={unavailable}
            className={`mt-3.5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35 ${
              inCart
                ? "border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                : "btn-primary !min-h-[48px] !rounded-xl !text-sm"
            }`}
          >
            {inCart ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" /> In your list
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" /> Add to list
              </>
            )}
          </button>
        </div>
      </div>
    </motion.article>
  );
}

export function PriceTag({ game, size = "md" }: { game: Game; size?: "sm" | "md" }) {
  const textSize = size === "sm" ? "text-sm" : "text-[17px]";
  if (game.final_price <= 0) {
    return <span className={`font-display ${textSize} font-bold text-white/60`}>Price at counter</span>;
  }
  return (
    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={`font-display ${textSize} font-extrabold tracking-[-0.02em] text-white`}>
        {formatDzd(game.final_price)}
      </span>
      {game.price_status === "promotion" && game.regular_price > game.final_price && (
        <span className="text-xs font-medium text-white/45 line-through">{formatDzd(game.regular_price)}</span>
      )}
    </span>
  );
}

// Re-export helper so pages can show a friendly label consistently.
export function priceText(game: Game): string {
  return priceLabel(game);
}
